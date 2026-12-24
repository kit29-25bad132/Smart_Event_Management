
from datetime import datetime, timezone

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import (
    Event,
    EventStatus,
    Venue,
    Registration,
    RegistrationStatus,
)
from app.services.application_service import notify


def _payload(data) -> dict:
    if hasattr(data, "model_dump"):
        return data.model_dump(exclude_unset=True)
    if isinstance(data, dict):
        return data.copy()
    raise TypeError("Event data must be a Pydantic model or dictionary")


def _validate(db: Session, values: dict, event_id=None) -> Venue:
    venue_id = values.get("venue_id")
    venue = db.scalar(
        select(Venue).where(Venue.id == venue_id).with_for_update()
    )

    if not venue or not venue.is_active:
        raise HTTPException(404, "Venue not found")

    start = values["starts_at"]
    end = values["ends_at"]
    capacity = values["capacity"]

    if (
        start.tzinfo is None or start.utcoffset() is None
        or end.tzinfo is None or end.utcoffset() is None
    ):
        raise HTTPException(
            422,
            "Event timestamps must include a timezone",
        )

    if start >= end:
        raise HTTPException(422, "starts_at must be before ends_at")

    if capacity > venue.capacity:
        raise HTTPException(422, "Event capacity exceeds venue capacity")

    conflict_query = select(func.count()).select_from(Event).where(
        Event.venue_id == venue.id,
        Event.status.in_([EventStatus.DRAFT, EventStatus.PUBLISHED]),
        Event.starts_at < end,
        Event.ends_at > start,
    )

    if event_id is not None:
        conflict_query = conflict_query.where(Event.id != event_id)

    if db.scalar(conflict_query):
        raise HTTPException(409, "Venue is already booked for this time")

    return venue


def create(db: Session, data, creator_id, *, event_id=None):
    values = _payload(data)

    if values.get("status", EventStatus.DRAFT) not in (
        EventStatus.DRAFT,
        EventStatus.PUBLISHED,
    ):
        raise HTTPException(
            422,
            "New events must be draft or published",
        )

    _validate(db, values)

    if event_id is not None:
        values["id"] = event_id
    event = Event(**values, created_by=creator_id)

    try:
        db.add(event)
        db.commit()
        db.refresh(event)
        return event
    except Exception:
        db.rollback()
        raise


def search(db, q=None, status=None, venue_id=None, page=1, page_size=20, include_all=False):
    stmt = select(Event) if include_all else select(Event).where(Event.status == EventStatus.PUBLISHED)

    if q:
        stmt = stmt.where(Event.title.ilike(f"%{q}%"))

    if status:
        stmt = stmt.where(Event.status == status)

    if venue_id:
        stmt = stmt.where(Event.venue_id == venue_id)

    total = db.scalar(
        select(func.count()).select_from(stmt.subquery())
    ) or 0

    events = list(
        db.scalars(
            stmt.order_by(Event.starts_at)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    )

    return events, total


def get(db: Session, event_id):
    event = db.get(Event, event_id)

    if not event or event.status != EventStatus.PUBLISHED:
        raise HTTPException(404, "Event not found")

    return event


def get_for_admin(db: Session, event_id):
    event = db.scalar(
        select(Event).where(Event.id == event_id).with_for_update()
    )

    if not event:
        raise HTTPException(404, "Event not found")

    return event


def update(db: Session, event_id, data):
    event = get_for_admin(db, event_id)

    if event.status in (EventStatus.CANCELLED, EventStatus.COMPLETED):
        raise HTTPException(
            409,
            "This event can no longer be updated",
        )

    changes = _payload(data)

    if not changes:
        raise HTTPException(
            422,
            "Provide at least one event field to update",
        )

    for field in (
        "title",
        "venue_id",
        "starts_at",
        "ends_at",
        "capacity",
        "status",
    ):
        if field in changes and changes[field] is None:
            raise HTTPException(
                422,
                f"{field} cannot be null",
            )

    if changes.get("status") == EventStatus.CANCELLED:
        raise HTTPException(
            422,
            "Use the event cancellation operation",
        )

    values = {
        "title": event.title,
        "description": event.description,
        "venue_id": event.venue_id,
        "starts_at": event.starts_at,
        "ends_at": event.ends_at,
        "capacity": event.capacity,
        "status": event.status,
    }
    values.update(changes)

    # Do not reduce capacity below active registrations.
    if "capacity" in changes:
        active_registrations = db.scalar(
            select(func.count())
            .select_from(Registration)
            .where(
                Registration.event_id == event.id,
                Registration.status == RegistrationStatus.ACTIVE,
            )
        ) or 0

        if values["capacity"] < active_registrations:
            raise HTTPException(
                409,
                f"Capacity cannot be reduced below the "
                f"{active_registrations} active registrations.",
            )

    _validate(db, values, event_id=event.id)

    try:
        for field, value in changes.items():
            setattr(event, field, value)

        if {"title", "venue_id", "starts_at", "ends_at"} & changes.keys():
            registrants = db.scalars(
                select(Registration.user_id).where(
                    Registration.event_id == event.id,
                    Registration.status == RegistrationStatus.ACTIVE,
                )
            ).all()
            for user_id in registrants:
                notify(db, user_id, "changed", f"Event update: {event.title} has changed. Please review the latest schedule and venue.", f"/events/{event.id}")

        db.commit()
        db.refresh(event)
        return event

    except Exception:
        db.rollback()
        raise


def cancel(db: Session, event_id):
    event = get_for_admin(db, event_id)

    if event.status == EventStatus.CANCELLED:
        raise HTTPException(409, "Event is already cancelled")

    if event.status == EventStatus.COMPLETED:
        raise HTTPException(
            409,
            "A completed event cannot be cancelled",
        )

    try:
        active = db.scalars(
            select(Registration).where(
                Registration.event_id == event.id,
                Registration.status == RegistrationStatus.ACTIVE,
            )
        ).all()
        now = datetime.now(timezone.utc)
        for registration in active:
            registration.status = RegistrationStatus.CANCELLED
            registration.cancelled_at = now
            notify(db, registration.user_id, "cancelled", f"Event cancelled: {event.title}. Your registration and ticket are no longer valid.", "/registrations")
        event.status = EventStatus.CANCELLED
        db.commit()
        db.refresh(event)
        return event

    except Exception:
        db.rollback()
        raise
