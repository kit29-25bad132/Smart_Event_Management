"""Plan and idempotently seed fictional demonstration venues and events.

Dry-run is the default. Applying requires an explicit --apply flag, an expected
database host, and an existing active administrator; the script never creates
users, changes roles, deletes rows, or resets the database.
"""
from __future__ import annotations

import argparse
import sys
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import UUID, uuid5, NAMESPACE_URL

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from sqlalchemy import select  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.models import Event, EventStatus, User, UserRole, Venue  # noqa: E402
from app.schemas.event import EventCreate, EventUpdate  # noqa: E402
from app.schemas.venue import VenueCreate, VenueUpdate  # noqa: E402
from app.services import event_service, venue_service  # noqa: E402

IST = timezone(timedelta(hours=5, minutes=30))
ANCHOR = datetime(2027, 1, 16, 9, 0, tzinfo=IST)
DEMO_NAMESPACE = uuid5(NAMESPACE_URL, "https://smart-event-management.local/demo/v1")

VENUES = (
    ("bengaluru-innovation-hall", "Bengaluru Innovation Hall", 300, "Koramangala, Bengaluru"),
    ("mumbai-harbour-conference-centre", "Mumbai Harbour Conference Centre", 480, "Bandra Kurla Complex, Mumbai"),
    ("delhi-civic-auditorium", "Delhi Civic Auditorium", 360, "Connaught Place, New Delhi"),
    ("hyderabad-tech-pavilion", "Hyderabad Tech Pavilion", 420, "HITEC City, Hyderabad"),
    ("pune-riverside-convention-hall", "Pune Riverside Convention Hall", 280, "Koregaon Park, Pune"),
    ("chennai-marina-hall", "Chennai Marina Hall", 250, "Mylapore, Chennai"),
    ("kolkata-heritage-assembly-hall", "Kolkata Heritage Assembly Hall", 220, "Park Street, Kolkata"),
    ("ahmedabad-riverfront-event-centre", "Ahmedabad Riverfront Event Centre", 320, "Sabarmati Riverfront, Ahmedabad"),
    ("jaipur-pink-city-banquet-hall", "Jaipur Pink City Banquet Hall", 180, "C-Scheme, Jaipur"),
    ("kochi-backwater-expo-centre", "Kochi Backwater Expo Centre", 240, "Marine Drive, Kochi"),
)

EVENTS = (
    ("mumbai-startup-growth-summit-2027", "Mumbai Startup Growth Summit 2027", "Business", "Practical sessions on startup finance, marketing and responsible business growth for early-stage teams."),
    ("ahmedabad-small-business-finance-clinic", "Ahmedabad Small Business Finance Clinic", "Business", "One-to-one guidance on cash flow, pricing and business planning for local founders."),
    ("delhi-entrepreneur-marketing-meetup", "Delhi Entrepreneur Marketing Meetup", "Business", "Peer learning on brand marketing and customer outreach for entrepreneurs."),
    ("jaipur-startup-investor-readiness-evening", "Jaipur Startup Investor Readiness Evening", "Business", "A practical briefing on finance records and investor conversations for startup teams."),
    ("bengaluru-ai-agents-hackathon-2027", "Bengaluru AI Agents Hackathon 2027", "Hackathons", "A coding contest where student teams prototype trustworthy AI assistants in a single day."),
    ("mumbai-fintech-build-weekend-hackathon", "Mumbai FinTech Build Weekend Hackathon", "Hackathons", "Teams design and pitch practical finance tools; mentors review each prototype."),
    ("hyderabad-healthtech-code-sprint", "Hyderabad HealthTech Code Sprint", "Hackathons", "A rapid coding contest for accessible healthcare ideas. Bring a laptop and student ID."),
    ("pune-green-mobility-hackathon", "Pune Green Mobility Hackathon", "Hackathons", "Student teams build low-cost mobility prototypes and present them to a jury."),
    ("delhi-public-speaking-workshop", "Delhi Public Speaking Workshop", "Workshops", "Hands-on training in clear structure, voice and confident delivery."),
    ("chennai-data-storytelling-bootcamp", "Chennai Data Storytelling Bootcamp", "Workshops", "A practical bootcamp on turning spreadsheets into clear charts and narratives."),
    ("kolkata-film-editing-workshop", "Kolkata Film Editing Workshop", "Workshops", "Hands-on training with timeline editing and sound basics for short films."),
    ("jaipur-entrepreneurship-workshop", "Jaipur Entrepreneurship Workshop", "Workshops", "A beginner-friendly workshop on validating ideas and planning a first venture."),
    ("chennai-cyber-safety-seminar", "Chennai Cyber Safety Seminar", "Seminars", "A seminar on protecting accounts, devices and personal data online."),
    ("hyderabad-data-privacy-webinar", "Hyderabad Webinar: Data Privacy Essentials", "Seminars", "An online webinar covering everyday choices for safer personal information."),
    ("kolkata-future-of-work-lecture", "Kolkata Lecture: The Future of Work", "Seminars", "A public lecture on changing workplaces, skills and lifelong learning."),
    ("india-cloud-technology-conference-2027", "India Cloud Technology Conference 2027", "Conferences", "A two-day conference on resilient cloud platforms, software delivery and technology leadership."),
    ("national-women-in-leadership-summit", "National Women in Leadership Summit", "Conferences", "A conference for emerging leaders featuring panels and structured networking."),
    ("global-education-symposium-2027", "Global Education Symposium 2027", "Conferences", "A symposium on inclusive classrooms and practical teaching research."),
    ("healthcare-innovation-conference", "Healthcare Innovation Conference", "Conferences", "A conference on affordable care delivery, patient safety and clinical collaboration."),
    ("bengaluru-music-festival-2027", "Bengaluru Music Festival 2027", "Cultural", "An evening of independent music, acoustic sets and community performances."),
    ("mumbai-dance-showcase", "Mumbai Dance Showcase", "Cultural", "A celebration of classical, contemporary and folk dance ensembles."),
    ("kolkata-cultural-drama-evening", "Kolkata Cultural Drama Evening", "Cultural", "Short theatre performances by community groups, followed by an artist discussion."),
    ("jaipur-heritage-festival", "Jaipur Heritage Festival", "Cultural", "A colourful programme of folk music, craft demonstrations and storytelling."),
    ("chennai-city-marathon", "Chennai City Marathon", "Sports", "A timed road marathon with 5 km, 10 km and half-marathon categories for runners."),
    ("pune-premier-cricket-tournament", "Pune Premier Cricket Tournament", "Sports", "A weekend cricket tournament for community clubs, with group matches and finals."),
    ("delhi-corporate-football-cup", "Delhi Corporate Football Cup", "Sports", "A friendly five-a-side football tournament for workplace teams."),
    ("hyderabad-ai-robotics-expo", "Hyderabad AI & Robotics Expo", "Technology", "Explore practical AI tools, robots and secure software design through live demonstrations."),
    ("pune-software-architecture-forum", "Pune Software Architecture Forum", "Technology", "Engineers share lessons on reliable systems, secure software and cloud operations."),
    ("ahmedabad-cloud-native-day", "Ahmedabad Cloud Native Day", "Technology", "Deep dives into containers, cloud deployment and resilient data systems."),
    ("bengaluru-generative-ai-demo-day", "Bengaluru Generative AI Demo Day", "Technology", "Live demonstrations of useful AI applications, evaluation methods and secure design."),
)

SPECIAL_STATUS = {
    "chennai-cyber-safety-seminar": EventStatus.CANCELLED,
    "jaipur-heritage-festival": EventStatus.DRAFT,
}


class SeedConflictError(RuntimeError):
    """The database state cannot be reconciled without overwriting user data."""


@dataclass(frozen=True)
class DemoVenue:
    id: UUID
    slug: str
    name: str
    capacity: int
    location: str
    is_active: bool = True


@dataclass(frozen=True)
class DemoEvent:
    id: UUID
    slug: str
    title: str
    description: str
    category: str
    venue_id: UUID
    starts_at: datetime
    ends_at: datetime
    capacity: int
    status: EventStatus


@dataclass(frozen=True)
class DemoPlan:
    venues: tuple[DemoVenue, ...]
    events: tuple[DemoEvent, ...]


@dataclass
class SeedResult:
    venue_actions: list[tuple[str, str]]
    event_actions: list[tuple[str, str]]
    applied: bool

    @property
    def venue_counts(self) -> dict[str, int]:
        return _counts(self.venue_actions)

    @property
    def event_counts(self) -> dict[str, int]:
        return _counts(self.event_actions)


def _demo_id(kind: str, slug: str) -> UUID:
    return uuid5(DEMO_NAMESPACE, f"{kind}/{slug}")


def _counts(actions: list[tuple[str, str]]) -> dict[str, int]:
    counts = {"create": 0, "update": 0, "noop": 0, "cancel": 0, "delete": 0}
    for action, _ in actions:
        counts[action] = counts.get(action, 0) + 1
    return counts


def build_demo_plan() -> DemoPlan:
    venues = tuple(
        DemoVenue(
            id=_demo_id("venue", slug),
            slug=slug,
            name=f"{name} (Demo)",
            capacity=capacity,
            location=location,
        )
        for slug, name, capacity, location in VENUES
    )
    by_id = {venue.id: venue for venue in venues}
    slot_fractions = (0.5, 0.65, 0.8)
    events = []
    for index, (slug, title, category, description) in enumerate(EVENTS):
        city = slug.split("-", 1)[0]
        venue = next((item for item in venues if item.slug.startswith(city + "-")), venues[index % len(venues)])
        starts_at = ANCHOR + timedelta(days=index * 4, hours=(index % 3) * 2)
        ends_at = starts_at + timedelta(hours=2 + index % 3)
        capacity = max(20, int(venue.capacity * slot_fractions[index // len(venues)]) // 10 * 10)
        events.append(
            DemoEvent(
                id=_demo_id("event", slug),
                slug=slug,
                title=title,
                description=f"{description} Free entry, registration required. Fictional demonstration event.",
                category=category,
                venue_id=by_id[venue.id].id,
                starts_at=starts_at,
                ends_at=ends_at,
                capacity=min(capacity, venue.capacity),
                status=SPECIAL_STATUS.get(slug, EventStatus.PUBLISHED),
            )
        )
    return DemoPlan(venues=venues, events=tuple(events))


def validate_demo_plan(plan: DemoPlan) -> None:
    venue_ids = {venue.id for venue in plan.venues}
    if len(venue_ids) != len(plan.venues) or len({venue.slug for venue in plan.venues}) != len(plan.venues):
        raise ValueError("Demo venue identifiers must be unique")
    if len({event.id for event in plan.events}) != len(plan.events) or len({event.slug for event in plan.events}) != len(plan.events):
        raise ValueError("Demo event identifiers must be unique")

    venues = {venue.id: venue for venue in plan.venues}
    active_by_venue: dict[UUID, list[DemoEvent]] = {}
    for venue in plan.venues:
        if venue.capacity <= 0 or not venue.name.strip() or not venue.location.strip():
            raise ValueError(f"Invalid demo venue: {venue.slug}")
    for event in plan.events:
        venue = venues.get(event.venue_id)
        if venue is None:
            raise ValueError(f"Unknown demo venue for event: {event.slug}")
        if event.capacity <= 0 or event.capacity > venue.capacity:
            raise ValueError(f"Invalid event capacity: {event.slug}")
        if event.starts_at.tzinfo is None or event.ends_at.tzinfo is None or event.starts_at >= event.ends_at:
            raise ValueError(f"Invalid event schedule: {event.slug}")
        if event.status in (EventStatus.DRAFT, EventStatus.PUBLISHED):
            for other in active_by_venue.setdefault(venue.id, []):
                if event.starts_at < other.ends_at and event.ends_at > other.starts_at:
                    raise ValueError(f"Demo events overlap: {event.slug}, {other.slug}")
            active_by_venue[venue.id].append(event)
    if len(plan.venues) != 10 or len(plan.events) != 30:
        raise ValueError("Demo plan must contain 10 venues and 30 events")


def _venue_changes(existing: Venue, spec: DemoVenue) -> dict:
    changes = {}
    for field in ("name", "capacity", "location"):
        if getattr(existing, field) != getattr(spec, field):
            changes[field] = getattr(spec, field)
    if not existing.is_active:
        raise SeedConflictError(f"Demo venue is inactive and will not be modified: {spec.slug}")
    return changes


def _event_values(spec: DemoEvent) -> dict:
    return {
        "title": spec.title,
        "description": spec.description,
        "venue_id": spec.venue_id,
        "starts_at": spec.starts_at,
        "ends_at": spec.ends_at,
        "capacity": spec.capacity,
        "status": spec.status,
    }


def _event_changes(existing: Event, spec: DemoEvent) -> dict:
    desired = _event_values(spec)
    changes = {}
    for field, value in desired.items():
        current = getattr(existing, field)
        if field == "status" and isinstance(current, EventStatus):
            current = current
        if current != value:
            changes[field] = value
    return changes


def apply_demo_plan(db: Session, plan: DemoPlan, *, apply: bool, admin: User | None = None) -> SeedResult:
    validate_demo_plan(plan)
    if apply and (admin is None or admin.role != UserRole.ADMIN or not admin.is_active):
        raise SeedConflictError("An existing active administrator is required for --apply")

    venue_actions: list[tuple[str, str]] = []
    for spec in plan.venues:
        existing = db.get(Venue, spec.id)
        if existing is None:
            venue_actions.append(("create", spec.slug))
            if apply:
                venue_service.create(
                    db,
                    VenueCreate(name=spec.name, capacity=spec.capacity, location=spec.location),
                    venue_id=spec.id,
                )
            continue
        changes = _venue_changes(existing, spec)
        if changes:
            venue_actions.append(("update", spec.slug))
            if apply:
                venue_service.update(db, spec.id, VenueUpdate(**changes))
        else:
            venue_actions.append(("noop", spec.slug))

    event_actions: list[tuple[str, str]] = []
    for spec in plan.events:
        existing = db.get(Event, spec.id)
        if existing is None:
            action = "cancel" if spec.status == EventStatus.CANCELLED else "create"
            event_actions.append((action, spec.slug))
            if apply:
                create_status = EventStatus.DRAFT if spec.status == EventStatus.CANCELLED else spec.status
                event_service.create(
                    db,
                    EventCreate(
                        title=spec.title,
                        description=spec.description,
                        venue_id=spec.venue_id,
                        starts_at=spec.starts_at,
                        ends_at=spec.ends_at,
                        capacity=spec.capacity,
                        status=create_status,
                    ),
                    admin.id,
                    event_id=spec.id,
                )
                if spec.status == EventStatus.CANCELLED:
                    event_service.cancel(db, spec.id)
            continue

        changes = _event_changes(existing, spec)
        if not changes:
            event_actions.append(("noop", spec.slug))
            continue
        if existing.status == EventStatus.COMPLETED:
            raise SeedConflictError(f"Demo event is completed and cannot be changed: {spec.slug}")
        if existing.status == EventStatus.CANCELLED and spec.status == EventStatus.CANCELLED:
            event_actions.append(("preserve", spec.slug))
            continue
        if existing.status == EventStatus.CANCELLED:
            raise SeedConflictError(f"Demo event was manually cancelled and cannot be reconciled: {spec.slug}")
        if spec.status == EventStatus.CANCELLED:
            event_actions.append(("cancel", spec.slug))
            if apply:
                other_changes = {key: value for key, value in changes.items() if key != "status"}
                if other_changes:
                    event_service.update(db, spec.id, EventUpdate(**other_changes))
                event_service.cancel(db, spec.id)
        else:
            event_actions.append(("update", spec.slug))
            if apply:
                event_service.update(db, spec.id, EventUpdate(**changes))

    return SeedResult(venue_actions=venue_actions, event_actions=event_actions, applied=apply)



def cleanup_demo_plan(db: Session, plan: DemoPlan, *, apply: bool) -> SeedResult:
    """Refuse cleanup when seed records changed or have user-created dependents."""
    from sqlalchemy import func
    from app.models import Registration
    event_actions = []
    venue_actions = []
    event_ids = {item.id for item in plan.events}
    for spec in plan.events:
        row = db.get(Event, spec.id)
        if row is None:
            continue
        if _event_changes(row, spec):
            raise SeedConflictError(f"Modified demonstration event preserved: {spec.slug}")
        # Check every incoming FK, including tickets, feedback, and saved events.
        from app.models.base import Base
        for table in Base.metadata.sorted_tables:
            for column in table.columns:
                if any(fk.target_fullname == "events.id" for fk in column.foreign_keys):
                    if db.scalar(select(func.count()).select_from(table).where(column == spec.id)):
                        raise SeedConflictError(f"Event has dependent activity; preserved: {spec.slug}")
        event_actions.append(("delete", spec.slug))
    for spec in plan.venues:
        row = db.get(Venue, spec.id)
        if row is None:
            continue
        if _venue_changes(row, spec):
            raise SeedConflictError(f"Modified demonstration venue preserved: {spec.slug}")
        if db.scalar(select(func.count()).select_from(Event).where(Event.venue_id == spec.id, Event.id.not_in(event_ids))):
            raise SeedConflictError(f"Venue has non-seed events; preserved: {spec.slug}")
        venue_actions.append(("delete", spec.slug))
    if apply:
        for spec in plan.events:
            row = db.get(Event, spec.id)
            if row is not None:
                db.delete(row)
        db.flush()
        for spec in plan.venues:
            row = db.get(Venue, spec.id)
            if row is not None:
                db.delete(row)
        db.flush()
    return SeedResult(venue_actions, event_actions, apply)

def execute_seed(engine, plan: DemoPlan, *, apply: bool, admin_id=None, cleanup=False) -> SeedResult:
    """Keep service-level commits in savepoints inside one atomic transaction."""
    with engine.connect() as connection:
        transaction = connection.begin()
        try:
            with Session(bind=connection, join_transaction_mode="create_savepoint", expire_on_commit=False) as db:
                admin = db.get(User, admin_id) if admin_id else None
                if apply and (admin is None or admin.role != UserRole.ADMIN or not admin.is_active):
                    raise SeedConflictError("An existing active administrator is required")
                result = cleanup_demo_plan(db, plan, apply=apply) if cleanup else apply_demo_plan(db, plan, apply=apply, admin=admin)
                db.flush()
                if apply:
                    db.commit()
            if apply:
                transaction.commit()
            else:
                transaction.rollback()
            return result
        except Exception:
            transaction.rollback()
            raise


def _sanitized_target() -> tuple[str, str, int | None]:
    from sqlalchemy.engine import make_url

    from app.core.config import get_settings

    url = make_url(get_settings().database_url)
    return (url.host or "unknown").lower(), url.database or "unknown", url.port


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cleanup", action="store_true", help="Remove only unchanged seed-owned records with no dependent activity")
    parser.add_argument("--apply", action="store_true", help="Persist the plan; without this flag only report intended actions")
    parser.add_argument("--admin-email", help="Existing active ADMIN account used as event creator (never created or promoted)")
    parser.add_argument("--expected-database-host", help="Required with --apply; must exactly match the configured database host")
    return parser


def main(argv: list[str] | None = None) -> int:
    from fastapi import HTTPException

    from app.db.session import SessionLocal

    parser = _parser()
    args = parser.parse_args(argv)
    host, database, port = _sanitized_target()
    target = f"{host}:{port}/{database}" if port else f"{host}/{database}"

    if args.apply:
        if not args.expected_database_host:
            parser.error("--expected-database-host is required with --apply")
        if args.expected_database_host.strip().lower() != host:
            parser.error(f"Configured database host does not match --expected-database-host ({target})")
        if not args.admin_email:
            parser.error("--admin-email is required with --apply")

    plan = build_demo_plan()
    with SessionLocal() as db:
        admin = None
        if args.admin_email:
            admin = db.scalar(
                select(User).where(
                    User.email == args.admin_email.strip().lower(),
                    User.role == UserRole.ADMIN,
                    User.is_active.is_(True),
                )
            )
            if admin is None and args.apply:
                parser.error("No matching active ADMIN account; create one through an approved process first")
        try:
            from app.db.session import engine
            result = execute_seed(engine, plan, apply=args.apply, admin_id=admin.id if admin else None, cleanup=args.cleanup)
        except SeedConflictError as exc:
            print(f"Refused: {exc}")
            return 1
        except HTTPException as exc:
            db.rollback()
            print(f"Refused by service validation: {exc.status_code} {exc.detail}")
            return 1

    print(f"Target: {target} (credentials redacted)")
    print(f"Mode: {'APPLY' if result.applied else 'DRY RUN'}")
    print(f"Planned venues: {len(plan.venues)} | actions: {result.venue_counts}")
    print(f"Planned events: {len(plan.events)} | actions: {result.event_counts}")
    for kind, actions in (("venue", result.venue_actions), ("event", result.event_actions)):
        for action, slug in actions:
            if action != "noop":
                print(f"  {kind} {action}: {slug}")
    print("No users were created or modified. Cleanup, when selected, is limited to unchanged seed records.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
