"""Safety-gated PostgreSQL integration tests."""
import os
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FutureTimeoutError
from threading import Barrier, BrokenBarrierError
from datetime import datetime, timedelta, timezone
from urllib.parse import urlsplit
from uuid import uuid4
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

TEST_DATABASE_URL = os.getenv("TEST_DATABASE_URL", "").strip()

def _target_id(url: str) -> tuple[str, str, int, str, str] | None:
    parsed = urlsplit(url)
    if not parsed.scheme or not parsed.hostname or not parsed.path:
        return None
    return (parsed.scheme.lower(), parsed.hostname.lower(), parsed.port or 5432, parsed.path.lstrip("/").lower(), (parsed.username or "").lower())

def _safe_test_database(url: str) -> tuple[bool, str]:
    if not url: return False, "TEST_DATABASE_URL is not configured"
    parsed = urlsplit(url); host = (parsed.hostname or "").lower()
    if parsed.scheme != "postgresql+psycopg": return False, "TEST_DATABASE_URL must use postgresql+psycopg"
    if host != "127.0.0.1" or (parsed.port or 5432) != 5434: return False, "TEST_DATABASE_URL must target isolated PostgreSQL at 127.0.0.1:5434"
    if any(marker in (parsed.path or "").lower() for marker in ("prod", "production", "main")): return False, "production-like database name rejected"
    try:
        from app.core.config import get_settings
        application_url = get_settings().database_url
    except Exception:
        return False, "application configuration could not be resolved safely"
    if _target_id(url) == _target_id(application_url): return False, "TEST_DATABASE_URL must not target the application database"
    return True, ""

SAFE_DATABASE, SAFETY_REASON = _safe_test_database(TEST_DATABASE_URL)
pytestmark = pytest.mark.skipif(not SAFE_DATABASE, reason=SAFETY_REASON)

if SAFE_DATABASE:
    from app.core.security import hash_password
    from app.db.session import get_db
    from app import main as main_module
    from app.main import app
    from app.models import User, UserRole
    from app.models import Event, EventStatus, Registration, RegistrationStatus, Venue
    from app.schemas.event import EventCreate
    from app.services import event_service, registration_service
    test_engine = create_engine(
        TEST_DATABASE_URL,
        pool_pre_ping=True,
        connect_args={"connect_timeout": 10, "options": "-c lock_timeout=10000 -c statement_timeout=15000"},
    )

@pytest.fixture()
def db_session():
    connection = test_engine.connect(); transaction = connection.begin(); session = Session(bind=connection, expire_on_commit=False, join_transaction_mode="create_savepoint")
    try: yield session
    finally: session.close(); transaction.rollback(); connection.close()

@pytest.fixture()
def client(db_session):
    def override_get_db(): yield db_session
    app.dependency_overrides[get_db] = override_get_db
    original_engine = main_module.engine
    main_module.engine = test_engine
    try:
        with TestClient(app) as test_client: yield test_client
    finally:
        app.dependency_overrides.clear()
        main_module.engine = original_engine

def _register(client, email=None):
    email = email or f"user-{uuid4().hex}@example.com"
    response = client.post("/api/auth/register", json={"email": email, "password": "ValidPass123!"})
    assert response.status_code == 201, f"registration failed: status={response.status_code} body={response.json()}"
    return response.json(), email

def _admin(db_session):
    user = User(email=f"admin-{uuid4().hex}@example.com", password_hash=hash_password("AdminPass123!"), role=UserRole.ADMIN)
    db_session.add(user); db_session.commit(); db_session.refresh(user); return user

def _venue(client, token, capacity=50):
    response = client.post("/api/venues", headers={"Authorization": f"Bearer {token}"}, json={"name": f"Venue {uuid4().hex}", "capacity": capacity, "location": "Test location"})
    assert response.status_code == 201; return response.json()

def _event(client, token, venue_id, status="PUBLISHED", capacity=10, start_offset_days=0, title=None):
    start = datetime.now(timezone.utc) + timedelta(days=2 + start_offset_days, hours=1)
    response = client.post("/api/events", headers={"Authorization": f"Bearer {token}"}, json={"title": title or f"Event {uuid4().hex}", "venue_id": venue_id, "starts_at": start.isoformat(), "ends_at": (start + timedelta(hours=2)).isoformat(), "capacity": capacity, "status": status})
    try:
        body = response.json()
    except ValueError:
        body = {"raw": response.text[:500]}
    assert response.status_code == 201, f"event creation failed: status={response.status_code} body={body}"
    return body

def test_registration_login_and_duplicate_email(client):
    _, email = _register(client)
    assert client.post("/api/auth/register", json={"email": email.upper(), "password": "ValidPass123!"}).status_code == 409
    login = client.post("/api/auth/login", json={"email": email, "password": "ValidPass123!"})
    assert login.status_code == 200; assert login.json()["access_token"]; assert "password_hash" not in login.json()["user"]

def test_authentication_and_user_restrictions(client):
    user, _ = _register(client); token = user["access_token"]; headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/auth/me", headers=headers).status_code == 200
    assert client.get("/api/venues", headers=headers).status_code == 200
    assert client.post("/api/venues", headers=headers, json={"name": "Denied", "capacity": 1, "location": "x"}).status_code == 403

def test_admin_venue_event_and_published_visibility(client, db_session):
    admin = _admin(db_session); token = client.post("/api/auth/login", json={"email": admin.email, "password": "AdminPass123!"}).json()["access_token"]
    venue = _venue(client, token); published = _event(client, token, venue["id"], "PUBLISHED"); draft = _event(client, token, venue["id"], "DRAFT", start_offset_days=1)
    listed = client.get("/api/events"); ids = {item["id"] for item in listed.json()}
    assert listed.status_code == 200; assert published["id"] in ids; assert draft["id"] not in ids; assert client.get(f"/api/events/{draft['id']}").status_code == 404

def test_admin_event_management_lists_all_statuses(client, db_session):
    admin = _admin(db_session)
    admin_token = client.post("/api/auth/login", json={"email": admin.email, "password": "AdminPass123!"}).json()["access_token"]
    venue = _venue(client, admin_token)
    published = _event(client, admin_token, venue["id"], "PUBLISHED")
    draft = _event(client, admin_token, venue["id"], "DRAFT", start_offset_days=1)

    public_ids = {item["id"] for item in client.get("/api/events").json()}
    assert published["id"] in public_ids
    assert draft["id"] not in public_ids

    manage = client.get("/api/events/manage", headers={"Authorization": f"Bearer {admin_token}"})
    assert manage.status_code == 200
    managed = {item["id"]: item for item in manage.json()}
    assert published["id"] in managed
    assert managed[draft["id"]]["status"] == "DRAFT"

    participant, _ = _register(client)
    forbidden = client.get("/api/events/manage", headers={"Authorization": f"Bearer {participant['access_token']}"})
    assert forbidden.status_code == 403


def test_registration_duplicate_capacity_and_cancellation(client, db_session):
    admin = _admin(db_session); admin_token = client.post("/api/auth/login", json={"email": admin.email, "password": "AdminPass123!"}).json()["access_token"]
    event = _event(client, admin_token, _venue(client, admin_token, 2)["id"], capacity=1)
    participant, _ = _register(client); headers = {"Authorization": f"Bearer {participant['access_token']}"}
    assert client.post(f"/api/events/{event['id']}/register", headers=headers).status_code == 201
    assert client.post(f"/api/events/{event['id']}/register", headers=headers).status_code == 409
    other, _ = _register(client)
    assert client.post(f"/api/events/{event['id']}/register", headers={"Authorization": f"Bearer {other['access_token']}"}).status_code == 409
    assert client.delete(f"/api/events/{event['id']}/register", headers=headers).status_code == 200

def test_user_cannot_cancel_another_users_registration(client, db_session):
    """A user can only cancel their own active registration."""

    admin = _admin(db_session)
    admin_token = client.post(
        "/api/auth/login",
        json={
            "email": admin.email,
            "password": "AdminPass123!",
        },
    ).json()["access_token"]

    venue = _venue(client, admin_token)
    event = _event(client, admin_token, venue["id"])

    user_a, _ = _register(client)
    user_b, _ = _register(client)

    headers_a = {
        "Authorization": f"Bearer {user_a['access_token']}"
    }
    headers_b = {
        "Authorization": f"Bearer {user_b['access_token']}"
    }

    # User A registers successfully.
    registered = client.post(
        f"/api/events/{event['id']}/register",
        headers=headers_a,
    )
    assert registered.status_code == 201

    # User B must not be able to cancel User A's registration.
    rejected = client.delete(
        f"/api/events/{event['id']}/register",
        headers=headers_b,
    )
    assert rejected.status_code == 404

    # User A's registration must still be active.
    cancelled = client.delete(
        f"/api/events/{event['id']}/register",
        headers=headers_a,
    )
    assert cancelled.status_code == 200

def test_invalid_token_and_validation_error_contract(client):
    invalid = client.get("/api/auth/me", headers={"Authorization": "Bearer invalid"})
    assert invalid.status_code == 401; assert invalid.json()["error"]["code"] == "HTTP_401"
    body = client.post("/api/auth/register", json={"email": "bad", "password": "x"})
    assert body.status_code == 422; assert body.json()["error"]["code"] == "VALIDATION_ERROR"

def test_expired_token_is_rejected(client):
    from app.core.security import decode_access_token
    from app.core.config import get_settings
    import jwt
    token = jwt.encode({"sub": str(uuid4()), "exp": datetime.now(timezone.utc) - timedelta(minutes=1)}, get_settings().jwt_secret_key, algorithm=get_settings().jwt_algorithm)
    response = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 401

def test_profile_update_and_duplicate_email_conflict(client):
    first, first_email = _register(client); second, second_email = _register(client)
    headers = {"Authorization": f"Bearer {first['access_token']}"}
    updated = client.patch("/api/users/me", headers=headers, json={"email": f"updated-{uuid4().hex}@example.com", "full_name": "Persistent User", "phone": "9876543210"})
    assert updated.status_code == 200 and updated.json()["email"].startswith("updated-")
    assert updated.json()["full_name"] == "Persistent User" and updated.json()["phone"] == "9876543210"
    conflict = client.patch("/api/users/me", headers=headers, json={"email": second_email})
    assert conflict.status_code == 409

def test_venue_update_availability_and_overlap_rejection(client, db_session):
    admin = _admin(db_session); token = client.post("/api/auth/login", json={"email": admin.email, "password": "AdminPass123!"}).json()["access_token"]
    venue = _venue(client, token); event = _event(client, token, venue["id"])
    updated = client.patch(f"/api/venues/{venue['id']}", headers={"Authorization": f"Bearer {token}"}, json={"location": "Updated location"})
    assert updated.status_code == 200
    start = datetime.fromisoformat(event["starts_at"])
    availability = client.get(f"/api/venues/{venue['id']}/availability", headers={"Authorization": f"Bearer {token}"}, params={"starts_at": start.isoformat(), "ends_at": (start + timedelta(hours=1)).isoformat()})
    assert availability.status_code == 200 and availability.json()["available"] is False
    overlap = client.post("/api/events", headers={"Authorization": f"Bearer {token}"}, json={"title": "Overlap", "venue_id": venue["id"], "starts_at": start.isoformat(), "ends_at": (start + timedelta(hours=1)).isoformat(), "capacity": 1, "status": "PUBLISHED"})
    assert overlap.status_code == 409

def test_event_update_cancel_and_registration_listing(client, db_session):
    admin = _admin(db_session); token = client.post("/api/auth/login", json={"email": admin.email, "password": "AdminPass123!"}).json()["access_token"]
    event = _event(client, token, _venue(client, token)["id"]); user, _ = _register(client); user_headers = {"Authorization": f"Bearer {user['access_token']}"}
    assert client.patch(f"/api/events/{event['id']}", headers={"Authorization": f"Bearer {token}"}, json={"title": "Updated"}).status_code == 200
    assert client.post(f"/api/events/{event['id']}/register", headers=user_headers).status_code == 201
    assert client.get(f"/api/events/{event['id']}/registrations", headers={"Authorization": f"Bearer {token}"}).status_code == 200
    assert client.post(f"/api/events/{event['id']}/cancel", headers={"Authorization": f"Bearer {token}"}).status_code == 200
    assert client.post(f"/api/events/{event['id']}/register", headers=user_headers).status_code == 409

def test_event_capacity_cannot_be_reduced_below_active_registrations(
    client,
    db_session,
):
    """Capacity cannot be reduced below active registrations."""

    admin = _admin(db_session)
    admin_token = client.post(
        "/api/auth/login",
        json={
            "email": admin.email,
            "password": "AdminPass123!",
        },
    ).json()["access_token"]

    admin_headers = {
        "Authorization": f"Bearer {admin_token}"
    }

    venue = _venue(client, admin_token)
    event = _event(
        client,
        admin_token,
        venue["id"],
        capacity=10,
    )

    user_a, _ = _register(client)
    user_b, _ = _register(client)

    headers_a = {
        "Authorization": f"Bearer {user_a['access_token']}"
    }
    headers_b = {
        "Authorization": f"Bearer {user_b['access_token']}"
    }

    # Both users successfully register.
    first = client.post(
        f"/api/events/{event['id']}/register",
        headers=headers_a,
    )
    second = client.post(
        f"/api/events/{event['id']}/register",
        headers=headers_b,
    )

    assert first.status_code == 201
    assert second.status_code == 201

    # Capacity cannot be reduced to 1 while 2 registrations are active.
    rejected = client.patch(
        f"/api/events/{event['id']}",
        headers=admin_headers,
        json={"capacity": 1},
    )

    assert rejected.status_code == 409
    assert "2 active registrations" in str(rejected.json())

    # Cancel one registration.
    cancelled = client.delete(
        f"/api/events/{event['id']}/register",
        headers=headers_b,
    )

    assert cancelled.status_code == 200

    # Now reducing capacity to 1 should succeed.
    accepted = client.patch(
        f"/api/events/{event['id']}",
        headers=admin_headers,
        json={"capacity": 1},
    )

    assert accepted.status_code == 200
    assert accepted.json()["capacity"] == 1

def test_saved_feedback_notifications_and_ticket_attendance_contract(client, db_session):
    admin = _admin(db_session)
    admin_token = client.post("/api/auth/login", json={"email": admin.email, "password": "AdminPass123!"}).json()["access_token"]
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    event = _event(client, admin_token, _venue(client, admin_token)["id"])
    user, _ = _register(client)
    headers = {"Authorization": f"Bearer {user['access_token']}"}

    saved = client.post(f"/api/saved-events/{event['id']}", headers=headers)
    duplicate_saved = client.post(f"/api/saved-events/{event['id']}", headers=headers)
    assert saved.status_code == 201 and duplicate_saved.status_code == 201
    assert saved.json()["id"] == duplicate_saved.json()["id"]

    assert client.post("/api/feedback", headers=headers, json={"event_id": event["id"], "overall_rating": 5, "organization_rating": 5, "venue_rating": 5, "comment": "too early"}).status_code == 403
    assert client.post(f"/api/events/{event['id']}/register", headers=headers).status_code == 201
    assert client.post(f"/api/events/{event['id']}/register", headers=headers).status_code == 409
    ticket = client.get("/api/tickets/me", headers=headers)
    assert ticket.status_code == 200 and ticket.json()[0]["public_code"].startswith("SE-")

    notes = client.get("/api/notifications", headers=headers)
    assert notes.status_code == 200 and [n["kind"] for n in notes.json()].count("registered") == 1
    feedback = client.post("/api/feedback", headers=headers, json={"event_id": event["id"], "overall_rating": 5, "organization_rating": 4, "venue_rating": 5, "comment": "Great event"})
    assert feedback.status_code == 201
    assert feedback.json()["event_title"] == event["title"]
    assert feedback.json()["user_email"] == user["user"]["email"]
    assert client.post("/api/feedback", headers=headers, json={"event_id": event["id"], "overall_rating": 5, "organization_rating": 4, "venue_rating": 5, "comment": "Duplicate"}).status_code == 409
    admin_feedback = client.get("/api/feedback", headers=admin_headers)
    assert admin_feedback.status_code == 200
    assert any(row["comment"] == "Great event" and row["event_title"] == event["title"] and row["user_email"] == user["user"]["email"] for row in admin_feedback.json())
    replied = client.patch(f"/api/feedback/{feedback.json()['id']}", headers=admin_headers, json={"reply": "Thank you"})
    assert replied.status_code == 200
    assert replied.json()["event_title"] == event["title"]
    assert replied.json()["reply"] == "Thank you"
    assert client.post(f"/api/tickets/{ticket.json()[0]['public_code']}/check-in", headers=headers).status_code == 403
    assert client.post(f"/api/tickets/{ticket.json()[0]['public_code']}/check-in", headers=admin_headers).status_code == 200
    assert client.post(f"/api/tickets/{ticket.json()[0]['public_code']}/check-in", headers=admin_headers).status_code == 409

def test_event_cancellation_notifies_users_and_invalidates_tickets(client, db_session):
    admin = _admin(db_session)
    admin_token = client.post("/api/auth/login", json={"email": admin.email, "password": "AdminPass123!"}).json()["access_token"]
    event = _event(client, admin_token, _venue(client, admin_token)["id"], start_offset_days=1)
    user, _ = _register(client)
    headers = {"Authorization": f"Bearer {user['access_token']}"}
    assert client.post(f"/api/events/{event['id']}/register", headers=headers).status_code == 201
    ticket = client.get("/api/tickets/me", headers=headers).json()[0]["public_code"]
    assert client.patch(f"/api/events/{event['id']}", headers={"Authorization": f"Bearer {admin_token}"}, json={"title": "Updated cancellation event"}).status_code == 200
    changed_notes = client.get("/api/notifications", headers=headers).json()
    assert any(n["kind"] == "changed" for n in changed_notes)
    assert client.post(f"/api/events/{event['id']}/cancel", headers={"Authorization": f"Bearer {admin_token}"}).status_code == 200
    assert client.post(f"/api/tickets/{ticket}/check-in", headers={"Authorization": f"Bearer {admin_token}"}).status_code == 404
    notes = client.get("/api/notifications", headers=headers).json()
    assert any(n["kind"] == "cancelled" and "no longer valid" in n["text"] for n in notes)

def test_transaction_rollback_isolation(client):
    _, email = _register(client)
    assert client.post("/api/auth/login", json={"email": email, "password": "WrongPass123!"}).status_code == 401

def _run_concurrent(workers, timeout=15):
    with ThreadPoolExecutor(max_workers=len(workers), thread_name_prefix="pg-concurrency") as pool:
        futures = [pool.submit(worker) for worker in workers]
        try:
            return [future.result(timeout=timeout) for future in futures]
        except FutureTimeoutError as exc:
            for future in futures: future.cancel()
            raise AssertionError(f"concurrency test exceeded {timeout}s timeout") from exc

def test_concurrent_last_seat_registration():
    """Two independent sessions compete for one remaining seat."""
    setup = Session(test_engine)
    admin = User(email=f"race-admin-{uuid4().hex}@example.com", password_hash=hash_password("AdminPass123!"), role=UserRole.ADMIN)
    venue = Venue(name=f"Concurrency Venue {uuid4().hex}", capacity=20, location="Test")
    user_a = User(email=f"race-a-{uuid4().hex}@example.com", password_hash=hash_password("ValidPass123!"), role=UserRole.USER)
    user_b = User(email=f"race-b-{uuid4().hex}@example.com", password_hash=hash_password("ValidPass123!"), role=UserRole.USER)
    existing = User(email=f"race-existing-{uuid4().hex}@example.com", password_hash=hash_password("ValidPass123!"), role=UserRole.USER)
    setup.add_all([admin, venue, user_a, user_b, existing]); setup.flush()
    start = datetime.now(timezone.utc) + timedelta(days=3)
    event = Event(created_by=admin.id, venue=venue, title=f"Race Event {uuid4().hex}", starts_at=start, ends_at=start + timedelta(hours=2), capacity=2, status=EventStatus.PUBLISHED)
    setup.add(event); setup.flush(); setup.add(Registration(event_id=event.id, user_id=existing.id))
    event_id = event.id
    user_ids = [user_a.id, user_b.id]
    cleanup_user_ids = [user_a.id, user_b.id, existing.id, admin.id]
    venue_id = venue.id
    setup.commit(); setup.close()
    barrier = Barrier(2)
    def attempt(user_id):
        connection = test_engine.connect(); session = Session(bind=connection, expire_on_commit=False)
        try:
            barrier.wait(timeout=10)
            user = session.get(User, user_id)
            registration_service.register(session, event_id, user)
            return 201
        except BrokenBarrierError:
            return 599
        except Exception as exc:
            return getattr(exc, "status_code", 500)
        finally:
            session.rollback(); session.close(); connection.close()
    try:
        results = _run_concurrent([lambda uid=uid: attempt(uid) for uid in user_ids])
        assert sorted(results) == [201, 409], results
        with test_engine.connect() as connection:
            count = connection.execute(select(func.count()).select_from(Registration).where(Registration.event_id == event_id, Registration.status == RegistrationStatus.ACTIVE)).scalar_one()
            assert count == 2
    finally:
        with Session(test_engine) as cleanup:
            cleanup.execute(delete(Registration).where(Registration.event_id == event_id)); cleanup.execute(delete(Event).where(Event.id == event_id)); cleanup.execute(delete(User).where(User.id.in_(cleanup_user_ids))); cleanup.execute(delete(Venue).where(Venue.id == venue_id)); cleanup.commit()

def test_concurrent_overlapping_venue_booking():
    """Two independent admin sessions compete for the same venue/time slot."""
    setup = Session(test_engine)
    admin = User(email=f"venue-race-admin-{uuid4().hex}@example.com", password_hash=hash_password("AdminPass123!"), role=UserRole.ADMIN)
    venue = Venue(name=f"Venue Race {uuid4().hex}", capacity=50, location="Test")
    setup.add_all([admin, venue]); setup.commit(); venue_id, admin_id = venue.id, admin.id; setup.close()
    start = datetime.now(timezone.utc) + timedelta(days=4)
    barrier = Barrier(2)
    def attempt(label):
        connection = test_engine.connect(); session = Session(bind=connection, expire_on_commit=False)
        try:
            barrier.wait(timeout=10)
            payload = EventCreate(title=f"Concurrent {label} {uuid4().hex}", venue_id=venue_id, starts_at=start, ends_at=start + timedelta(hours=2), capacity=10, status=EventStatus.PUBLISHED)
            event_service.create(session, payload, admin_id)
            return 201
        except BrokenBarrierError:
            return 599
        except Exception as exc:
            return getattr(exc, "status_code", 500)
        finally:
            session.rollback(); session.close(); connection.close()
    try:
        results = _run_concurrent([lambda: attempt("a"), lambda: attempt("b")])
        assert sorted(results) == [201, 409], results
        with test_engine.connect() as connection:
            count = connection.execute(select(func.count()).select_from(Event).where(Event.venue_id == venue_id, Event.status.in_([EventStatus.DRAFT, EventStatus.PUBLISHED]), Event.starts_at < start + timedelta(hours=2), Event.ends_at > start)).scalar_one()
            assert count == 1
    finally:
        with Session(test_engine) as cleanup:
            cleanup.execute(delete(Event).where(Event.venue_id == venue_id)); cleanup.execute(delete(User).where(User.id == admin_id)); cleanup.execute(delete(Venue).where(Venue.id == venue_id)); cleanup.commit()


def test_agent_creates_searches_and_retrieves_published_event(client, db_session, monkeypatch):
    from unittest.mock import Mock

    from app.agent.graph import ToolCall
    from app.api import agent

    admin = _admin(db_session)
    login = client.post("/api/auth/login", json={"email": admin.email, "password": "AdminPass123!"})
    token = login.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    venue = _venue(client, token)
    title = f"Agent demonstration {uuid4().hex}"
    start = datetime.now(timezone.utc) + timedelta(days=2)
    selector = Mock()
    monkeypatch.setattr(agent, "get_selector", lambda: selector)
    selector.select.return_value = ToolCall(name="create_event", arguments={
        "title": title, "venue_id": venue["id"], "starts_at": start.isoformat(),
        "ends_at": (start + timedelta(hours=2)).isoformat(), "capacity": 10,
        "status": "PUBLISHED",
    })

    created = client.post("/api/agent/chat", headers=headers,
                          json={"message": "Create a published event", "allow_create": True})
    assert created.status_code == 200
    event = created.json()["tool_results"][0]
    assert event["title"] == title
    assert event["created_by"] == str(admin.id)

    selector.select.return_value = ToolCall(name="search_events", arguments={"q": title})
    found = client.post("/api/agent/chat", headers=headers, json={"message": f"Find {title}"})
    assert found.status_code == 200
    assert found.json()["tool_results"][0]["events"] == [event]

    selector.select.return_value = ToolCall(name="get_event_details", arguments={"event_id": event["id"]})
    details = client.post("/api/agent/chat", headers=headers, json={"message": f"Show {event['id']}"})
    assert details.status_code == 200
    assert details.json()["tool_results"] == [event]


def test_knowledge_ingestion_versions_and_soft_deletion(db_session):
    from app.rag.service import (
        answer_question,
        deactivate_document,
        ingest_document,
    )

    admin = _admin(db_session)

    class FixedEmbedder:
        def embed_documents(self, texts):
            return [[1.0] + [0.0] * 767 for _ in texts]

        def embed_query(self, text):
            return [1.0] + [0.0] * 767

    source = f"test-policy-{uuid4().hex}"
    first = ingest_document(
        db_session,
        admin,
        source=source,
        title="Test Policy",
        mime_type="text/plain",
        content="Version one policy.",
        embedder=FixedEmbedder(),
    )
    second = ingest_document(
        db_session,
        admin,
        source=source,
        title="Test Policy",
        mime_type="text/plain",
        content="Version two policy.",
        embedder=FixedEmbedder(),
    )
    assert first.version == 1
    assert second.version == 2
    assert first.is_active is False
    assert second.is_active is True

    class FixedGenerator:
        def generate(self, question, evidence):
            assert evidence[0]["text"] == "Version two policy."
            return "Version two policy [S1]."

    answer = answer_question(
        db_session,
        "What is the policy?",
        embedder=FixedEmbedder(),
        generator=FixedGenerator(),
        minimum_similarity=0.5,
    )
    assert answer["insufficient_evidence"] is False
    assert answer["citations"][0]["version"] == 2

    deactivate_document(db_session, second.id)
    removed = answer_question(
        db_session,
        "What is the policy?",
        embedder=FixedEmbedder(),
        generator=FixedGenerator(),
        minimum_similarity=0.5,
    )
    assert removed["insufficient_evidence"] is True


def test_reembedding_preserves_legacy_vector_and_is_idempotent(db_session):
    from app.models import KnowledgeChunk, KnowledgeDocument
    from scripts.reembed_knowledge import reembed_document
    from unittest.mock import Mock
    admin = _admin(db_session)
    doc = KnowledgeDocument(source=f"legacy-{uuid4()}", title="Legacy policy", version=1, mime_type="text/plain", content_hash="0"*64, content="Preserve this policy", uploaded_by=admin.id)
    db_session.add(doc); db_session.flush()
    chunk = KnowledgeChunk(document_id=doc.id, chunk_index=0, content=doc.content, legacy_embedding=[1.0]+[0.0]*1535)
    db_session.add(chunk); db_session.commit()
    provider = Mock()
    provider.embed_documents.return_value = [[1.0]+[0.0]*767]
    assert reembed_document(db_session, doc.id, provider) == 1
    db_session.refresh(chunk)
    assert len(chunk.legacy_embedding) == 1536
    assert len(chunk.embedding) == 768
    assert doc.content == "Preserve this policy" and doc.is_active
    provider.embed_documents.return_value = []
    assert reembed_document(db_session, doc.id, provider) == 0

# ---------------------------------------------------------
# Observability, audit, privacy and hardening regressions
# ---------------------------------------------------------

def test_agent_run_persists_session_tools_and_admin_can_list(client, db_session):
    from app.models import AgentRun, AgentSession, ToolCallRecord

    admin = _admin(db_session)
    admin_token = client.post(
        "/api/auth/login",
        json={"email": admin.email, "password": "AdminPass123!"},
    ).json()["access_token"]
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    venue = _venue(client, admin_token)
    event = _event(client, admin_token, venue["id"], capacity=5)
    participant, _ = _register(client)
    user_headers = {"Authorization": f"Bearer {participant['access_token']}"}

    first = client.post(
        "/api/agent/chat",
        headers=user_headers,
        json={
            "message": f"Register me for event {event['id']}",
            "session_id": "session-observability-test",
        },
    )
    assert first.status_code == 200, first.text
    first_body = first.json()
    assert first_body["run_id"]
    assert first_body["session_id"] == "session-observability-test"
    assert "Registration successful" in first_body["final_response"]

    second = client.post(
        "/api/chat",
        headers=user_headers,
        json={
            "message": "Cancel event",
            "session_id": "session-observability-test",
        },
    )
    assert second.status_code == 200, second.text
    assert second.json()["session_id"] == "session-observability-test"
    assert "Only an administrator" in second.json()["final_response"]

    session_row = db_session.scalar(
        select(AgentSession).where(AgentSession.session_key == "session-observability-test")
    )
    assert session_row is not None
    runs = list(
        db_session.scalars(
            select(AgentRun)
            .where(AgentRun.session_id == session_row.id)
            .order_by(AgentRun.created_at)
        )
    )
    assert len(runs) == 2
    assert runs[0].intent == "register_participant"
    assert runs[0].status == "COMPLETED"
    assert runs[0].provider == "deterministic"
    assert runs[0].latency_ms >= 0
    traces = list(
        db_session.scalars(
            select(ToolCallRecord).where(ToolCallRecord.run_id == runs[0].id)
        )
    )
    assert [trace.tool_name for trace in traces] == ["register_participant"]
    assert traces[0].status == "COMPLETED"
    assert traces[0].result is not None
    assert traces[0].result["event_id"] == event["id"]
    assert "password" not in traces[0].arguments

    forbidden = client.get("/api/agent/runs", headers=user_headers)
    assert forbidden.status_code == 403
    listed = client.get("/api/agent/runs?limit=10", headers=admin_headers)
    assert listed.status_code == 200, listed.text
    payload = listed.json()
    assert payload["total"] >= 2
    assert any(
        item["id"] == first_body["run_id"] and item["tool_calls"]
        for item in payload["items"]
    )
    assert any(item["user_message"] == "Cancel event" for item in payload["items"])


def test_observability_redacts_secrets_and_document_content(db_session):
    from app.models import AgentRun, ToolCallRecord, User
    from app.services.observability_service import record_agent_run

    user = User(email=f"obs-{uuid4().hex}@example.com", password_hash=hash_password("ValidPass123!"))
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)

    run, session_key = record_agent_run(
        db_session,
        user=user,
        message="Explain policy and search",
        session_key=None,
        request_id="req-1",
        state={
            "intent": "hybrid",
            "final_response": "Answer [S1]",
            "tool_traces": [
                {
                    "tool_name": "ask_policy",
                    "arguments": {"question": "policy?", "password": "hunter2", "api_key": "secret"},
                    "result": {
                        "answer": "Answer [S1]",
                        "citations": [{"title": "Policy", "excerpt": "confidential clause"}],
                        "access_token": "abc",
                    },
                    "status": "COMPLETED",
                    "error_message": None,
                    "latency_ms": 12,
                }
            ],
        },
        provider="deterministic",
        model=None,
    )
    assert run is not None
    assert session_key
    stored_run = db_session.get(AgentRun, run.id)
    assert stored_run is not None
    trace = db_session.scalar(select(ToolCallRecord).where(ToolCallRecord.run_id == run.id))
    assert trace is not None
    assert trace.arguments["password"] == "[redacted]"
    assert trace.arguments["api_key"] == "[redacted]"
    assert trace.result["access_token"] == "[redacted]"
    assert trace.result["citations"][0]["excerpt"] == "[redacted]"


def test_audit_logs_capture_admin_actions_and_are_admin_only(client, db_session):
    from app.models import AuditLog

    admin = _admin(db_session)
    admin_token = client.post(
        "/api/auth/login",
        json={"email": admin.email, "password": "AdminPass123!"},
    ).json()["access_token"]
    headers = {"Authorization": f"Bearer {admin_token}"}
    venue = _venue(client, admin_token)
    event = _event(client, admin_token, venue["id"])
    client.delete(f"/api/events/{event['id']}", headers=headers)

    actions = {
        row.action
        for row in db_session.scalars(
            select(AuditLog).where(AuditLog.resource_type.in_(["venue", "event"]))
        )
    }
    assert {"venue.create", "event.create", "event.cancel"}.issubset(actions)

    participant, _ = _register(client)
    user_headers = {"Authorization": f"Bearer {participant['access_token']}"}
    assert client.get("/api/audit-logs", headers=user_headers).status_code == 403
    listed = client.get("/api/audit-logs?limit=20", headers=headers)
    assert listed.status_code == 200
    assert listed.json()["total"] >= 3
    assert all("details" in item for item in listed.json()["items"])


def test_public_event_feedback_hides_email_but_admin_keeps_it(client, db_session):
    admin = _admin(db_session)
    admin_token = client.post(
        "/api/auth/login",
        json={"email": admin.email, "password": "AdminPass123!"},
    ).json()["access_token"]
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    venue = _venue(client, admin_token)
    event = _event(client, admin_token, venue["id"])
    participant, email = _register(client)
    user_headers = {"Authorization": f"Bearer {participant['access_token']}"}
    profile = client.patch(
        "/api/users/me",
        headers=user_headers,
        json={"full_name": "Ada Participant"},
    )
    assert profile.status_code == 200
    assert client.post(
        f"/api/events/{event['id']}/register",
        headers=user_headers,
    ).status_code == 201
    feedback = client.post(
        "/api/feedback",
        headers=user_headers,
        json={
            "event_id": event["id"],
            "overall_rating": 5,
            "organization_rating": 4,
            "venue_rating": 4,
            "comment": "Great event",
        },
    )
    assert feedback.status_code == 201, feedback.text

    public = client.get(f"/api/events/{event['id']}/feedback")
    assert public.status_code == 200
    public_row = public.json()[0]
    assert public_row["user_email"] is None
    assert public_row["user_name"] == "Ada Participant"
    assert email not in public.text

    internal = client.get("/api/feedback", headers=admin_headers)
    assert internal.status_code == 200
    assert internal.json()[0]["user_email"] == email


def test_inactive_user_cannot_login_and_avatar_validation(client, db_session):
    from app.models import User

    participant, email = _register(client)
    headers = {"Authorization": f"Bearer {participant['access_token']}"}
    large_avatar = "data:image/png;base64," + ("A" * 4000)
    updated = client.patch(
        "/api/users/me",
        headers=headers,
        json={"avatar_url": large_avatar},
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["avatar_url"] == large_avatar
    rejected = client.patch(
        "/api/users/me",
        headers=headers,
        json={"avatar_url": "javascript:alert(1)"},
    )
    assert rejected.status_code == 422

    user = db_session.scalar(select(User).where(User.email == email))
    user.is_active = False
    db_session.commit()
    login = client.post(
        "/api/auth/login",
        json={"email": email, "password": "ValidPass123!"},
    )
    assert login.status_code == 401


def test_public_venue_reads_and_database_check_constraints(client, db_session):
    from sqlalchemy.exc import IntegrityError
    from app.models import Venue

    admin = _admin(db_session)
    admin_token = client.post(
        "/api/auth/login",
        json={"email": admin.email, "password": "AdminPass123!"},
    ).json()["access_token"]
    venue = _venue(client, admin_token)
    assert client.get("/api/venues").status_code == 200
    assert client.get(f"/api/venues/{venue['id']}").status_code == 200

    db_session.add(
        Venue(name="Invalid capacity", capacity=0, location="Nowhere")
    )
    with pytest.raises(IntegrityError):
        db_session.commit()
    db_session.rollback()


def test_event_search_treats_sql_injection_payloads_as_literal(client, db_session):
    admin = _admin(db_session)
    admin_token = client.post(
        "/api/auth/login",
        json={"email": admin.email, "password": "AdminPass123!"},
    ).json()["access_token"]
    venue = _venue(client, admin_token)
    event = _event(client, admin_token, venue["id"], title="SQL Safety Event")

    for payload in [
        "' OR 1=1 --",
        "'; DROP TABLE events; --",
        "%' OR '1'='1",
        "' UNION SELECT * FROM users --",
    ]:
        response = client.get("/api/events", params={"q": payload})
        assert response.status_code == 200, response.text
        assert response.json() == []

    preserved = client.get(f"/api/events/{event['id']}")
    assert preserved.status_code == 200
    assert preserved.json()["title"] == "SQL Safety Event"
    assert client.get("/api/events").json()[0]["id"] == event["id"]


def test_demo_seed_idempotency_and_cleanup_guards(db_session):
    from scripts.seed_demo_data import apply_demo_plan, build_demo_plan, cleanup_demo_plan, SeedConflictError
    admin = User(email="seed-integration@example.invalid", password_hash=hash_password("Strong-test-only-123!"), role=UserRole.ADMIN, is_active=True)
    db_session.add(admin)
    db_session.flush()
    plan = build_demo_plan()
    first = apply_demo_plan(db_session, plan, apply=True, admin=admin)
    second = apply_demo_plan(db_session, plan, apply=True, admin=admin)
    assert first.venue_counts["create"] == 10
    assert second.venue_counts["noop"] == 10
    assert second.event_counts["noop"] == 30
    event = db_session.get(Event, plan.events[0].id)
    original_title = event.title
    event.title = "Owner-modified event"
    db_session.flush()
    with pytest.raises(SeedConflictError, match="Modified demonstration event"):
        cleanup_demo_plan(db_session, plan, apply=True)
    assert db_session.get(Event, plan.events[0].id) is not None
    event.title = original_title
    db_session.flush()
    cleanup = cleanup_demo_plan(db_session, plan, apply=True)
    assert cleanup.event_counts["delete"] == 30
    assert cleanup.venue_counts["delete"] == 10
