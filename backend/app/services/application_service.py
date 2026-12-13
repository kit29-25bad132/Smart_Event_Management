import secrets
from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy import select, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import Attendance, Event, Feedback, Notification, Registration, RegistrationStatus, SavedEvent, Ticket, User


def create_ticket(db: Session, registration_id: UUID) -> Ticket:
    ticket = db.scalar(select(Ticket).where(Ticket.registration_id == registration_id))
    if ticket:
        return ticket
    ticket = Ticket(registration_id=registration_id, public_code="SE-" + secrets.token_urlsafe(24))
    db.add(ticket)
    return ticket


def notify(db: Session, user_id: UUID, kind: str, text: str, href: str | None):
    db.add(Notification(user_id=user_id, kind=kind, text=text, href=href))


def save_event(db: Session, user: User, event_id: UUID) -> SavedEvent:
    if not db.scalar(select(Event.id).where(Event.id == event_id, Event.status == "PUBLISHED")):
        raise HTTPException(404, "Published event not found")
    row = db.scalar(select(SavedEvent).where(SavedEvent.user_id == user.id, SavedEvent.event_id == event_id))
    if row:
        return row
    row = SavedEvent(user_id=user.id, event_id=event_id)
    db.add(row)
    db.commit(); db.refresh(row)
    return row


def remove_event(db: Session, user: User, event_id: UUID):
    row = db.scalar(select(SavedEvent).where(SavedEvent.user_id == user.id, SavedEvent.event_id == event_id))
    if not row:
        raise HTTPException(404, "Saved event not found")
    db.delete(row); db.commit()


def submit_feedback(db: Session, user: User, data):
    registration = db.scalar(select(Registration).where(Registration.user_id == user.id, Registration.event_id == data.event_id, Registration.status == RegistrationStatus.ACTIVE))
    if not registration:
        raise HTTPException(403, "Feedback is available after an active registration")
    if db.scalar(select(Feedback).where(Feedback.user_id == user.id, Feedback.event_id == data.event_id)):
        raise HTTPException(409, "Feedback already submitted for this event")
    row = Feedback(user_id=user.id, **data.model_dump())
    db.add(row); db.commit(); db.refresh(row)
    return row


def ticket_for_user(db: Session, ticket_id: UUID, user: User):
    row = db.execute(select(Ticket, Registration, Event).join(Registration, Ticket.registration_id == Registration.id).join(Event, Registration.event_id == Event.id).where(Ticket.id == ticket_id, Registration.user_id == user.id)).first()
    if not row:
        raise HTTPException(404, "Ticket not found")
    return row


def check_in(db: Session, code: str, admin: User):
    row = db.execute(select(Ticket, Registration, Event).join(Registration, Ticket.registration_id == Registration.id).join(Event, Registration.event_id == Event.id).where(Ticket.public_code == code).with_for_update()).first()
    if not row or row.Registration.status != RegistrationStatus.ACTIVE or row.Event.status != "PUBLISHED":
        raise HTTPException(404, "Active ticket not found")
    if db.scalar(select(Attendance).where(Attendance.ticket_id == row.Ticket.id)):
        raise HTTPException(409, "Ticket has already been checked in")
    attendance = Attendance(ticket_id=row.Ticket.id, checked_in_by=admin.id)
    try:
        db.add(attendance); db.commit(); db.refresh(attendance)
        return attendance
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "Ticket has already been checked in") from exc
