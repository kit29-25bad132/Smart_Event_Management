"""Deterministic tests for the demonstration data plan and dry-run."""
import re

from scripts.seed_demo_data import (
    DemoPlan,
    apply_demo_plan,
    build_demo_plan,
    validate_demo_plan,
)


CATEGORIES = [
    ("Hackathons", re.compile(r"hackathon|coding contest", re.IGNORECASE)),
    ("Workshops", re.compile(r"workshop|bootcamp|hands-on|training", re.IGNORECASE)),
    ("Business", re.compile(r"business|startup|entrepreneur|finance|marketing", re.IGNORECASE)),
    ("Seminars", re.compile(r"seminar|webinar|lecture|talk", re.IGNORECASE)),
    ("Conferences", re.compile(r"conference|summit|symposium", re.IGNORECASE)),
    ("Cultural", re.compile(r"cultural|music|dance|festival|drama", re.IGNORECASE)),
    ("Sports", re.compile(r"sport|cricket|football|marathon|tournament", re.IGNORECASE)),
    ("Technology", re.compile(r"\bai\b|tech|cloud|software|data|design|cyber|robot", re.IGNORECASE)),
]


class EmptySession:
    def __init__(self):
        self.lookups = []

    def get(self, model, identifier):
        self.lookups.append((model.__name__, identifier))
        return None


def test_demo_plan_has_ten_venues_and_thirty_valid_events():
    plan = build_demo_plan()

    assert len(plan.venues) == 10
    assert len(plan.events) == 30
    assert len({venue.id for venue in plan.venues}) == 10
    assert len({event.id for event in plan.events}) == 30
    assert len({event.title for event in plan.events}) == 30
    assert all(1 <= event.capacity <= next(v for v in plan.venues if v.id == event.venue_id).capacity for event in plan.events)
    assert sum(event.status.value == "PUBLISHED" for event in plan.events) == 28
    assert sum(event.status.value == "DRAFT" for event in plan.events) == 1
    assert sum(event.status.value == "CANCELLED" for event in plan.events) == 1
    validate_demo_plan(plan)


def test_plan_ids_are_stable_across_calls():
    first = build_demo_plan()
    second = build_demo_plan()

    assert first == second


def test_event_text_matches_frontend_category_precedence():
    for event in build_demo_plan().events:
        text = f"{event.title} {event.description}"
        inferred = next((name for name, pattern in CATEGORIES if pattern.search(text)), "Other")
        assert inferred == event.category, event.title


def test_plan_rejects_overlapping_active_events():
    from dataclasses import replace

    plan = build_demo_plan()
    first, second = plan.events[:2]
    overlapping = replace(
        second,
        venue_id=first.venue_id,
        starts_at=first.starts_at,
        ends_at=first.ends_at,
    )
    invalid = DemoPlan(venues=plan.venues, events=(first, overlapping))

    try:
        validate_demo_plan(invalid)
    except ValueError as exc:
        assert "overlap" in str(exc)
    else:
        raise AssertionError("overlap should be rejected")


def test_dry_run_reports_only_actions_and_does_not_write():
    plan = build_demo_plan()
    db = EmptySession()

    result = apply_demo_plan(db, plan, apply=False)

    assert result.applied is False
    assert result.venue_counts["create"] == 10
    assert result.event_counts["create"] == 29
    assert result.event_counts["cancel"] == 1
    assert len(db.lookups) == 40


def _seed_database():
    from sqlalchemy import create_engine
    from app.models.base import Base
    from app.models import User, UserRole
    from sqlalchemy.orm import Session
    engine = create_engine("sqlite://")
    # Python sqlite's legacy mode does not begin transactions on SELECT/SAVEPOINT.
    from sqlalchemy import event
    @event.listens_for(engine, "connect")
    def connect(connection, _):
        connection.isolation_level = None
    @event.listens_for(engine, "begin")
    def begin(connection):
        connection.exec_driver_sql("BEGIN")
    tables = [table for table in Base.metadata.sorted_tables if not table.name.startswith("knowledge_")]
    Base.metadata.create_all(engine, tables=tables)
    with Session(engine) as db:
        admin = User(email="seed-admin@example.invalid", password_hash="isolated-test", role=UserRole.ADMIN, is_active=True)
        db.add(admin)
        db.commit()
        admin_id = admin.id
    return engine, admin_id


def test_seed_rolls_back_service_commits_on_late_failure(monkeypatch):
    import pytest
    from sqlalchemy import select, func
    from sqlalchemy.orm import Session
    from app.models import Venue, Event
    from scripts import seed_demo_data as seed
    engine, admin_id = _seed_database()
    original = seed.event_service.create
    calls = 0
    def failing(*args, **kwargs):
        nonlocal calls
        calls += 1
        if calls == 3:
            raise RuntimeError("injected late failure")
        return original(*args, **kwargs)
    monkeypatch.setattr(seed.event_service, "create", failing)
    with pytest.raises(RuntimeError, match="injected late failure"):
        seed.execute_seed(engine, build_demo_plan(), apply=True, admin_id=admin_id)
    with Session(engine) as db:
        assert db.scalar(select(func.count()).select_from(Venue)) == 0
        assert db.scalar(select(func.count()).select_from(Event)) == 0


def test_seed_dry_run_does_not_persist_records():
    from sqlalchemy import select, func
    from sqlalchemy.orm import Session
    from app.models import Venue
    from scripts.seed_demo_data import execute_seed
    engine, _ = _seed_database()
    result = execute_seed(engine, build_demo_plan(), apply=False)
    assert result.venue_counts["create"] == 10
    with Session(engine) as db:
        assert db.scalar(select(func.count()).select_from(Venue)) == 0
