from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import Event, EventStatus, Registration, RegistrationStatus, Venue


def create(db: Session, data, *, venue_id: UUID | None = None):
    values = data.model_dump()
    if venue_id is not None:
        values["id"] = venue_id
    venue = Venue(**values)
    db.add(venue)
    db.commit()
    db.refresh(venue)
    return venue


def list_active(db: Session):
    return list(db.scalars(select(Venue).where(Venue.is_active.is_(True)).order_by(Venue.name)))


def get(db: Session, venue_id: UUID):
    venue = db.get(Venue, venue_id)
    if not venue:
        raise HTTPException(404, "Venue not found")
    return venue


def update(db: Session, venue_id: UUID, data):
    venue = get(db, venue_id)
    changes = data.model_dump(exclude_unset=True)
    new_capacity = changes.get("capacity")
    if new_capacity is not None and new_capacity < venue.capacity:
        scheduled_events = select(Event).where(
            Event.venue_id == venue_id,
            Event.status.in_([EventStatus.DRAFT, EventStatus.PUBLISHED]),
        ).subquery()
        max_event_capacity = (
            db.scalar(select(func.max(scheduled_events.c.capacity))) or 0
        )
        active_registrations = (
            db.scalar(
                select(func.count())
                .select_from(Registration)
                .join(Event, Event.id == Registration.event_id)
                .where(
                    Event.venue_id == venue_id,
                    Event.status.in_([EventStatus.DRAFT, EventStatus.PUBLISHED]),
                    Registration.status == RegistrationStatus.ACTIVE,
                )
            )
            or 0
        )
        if new_capacity < max(max_event_capacity, active_registrations):
            raise HTTPException(
                409,
                "Venue capacity cannot be lower than its scheduled events or active registrations",
            )
    for key, value in changes.items():
        setattr(venue, key, value)
    db.commit()
    db.refresh(venue)
    return venue


def availability(db: Session, venue_id: UUID, starts_at, ends_at):
    get(db, venue_id)
    conflicts = list(
        db.scalars(
            select(Event).where(
                Event.venue_id == venue_id,
                Event.status.in_([EventStatus.DRAFT, EventStatus.PUBLISHED]),
                Event.starts_at < ends_at,
                Event.ends_at > starts_at,
            )
        )
    )
    return {"available": not conflicts, "conflicts": conflicts}
