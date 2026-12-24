from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_admin
from app.db.session import get_db
from app.models import Attendance, Event, Feedback, Notification, Registration, RegistrationStatus, SavedEvent, Ticket, User
from app.schemas.application import AttendanceOut, FeedbackCreate, FeedbackOut, FeedbackReply, NotificationOut, SavedEventOut, TicketOut
from app.services.application_service import check_in, remove_event, save_event, submit_feedback, ticket_for_user
from app.services.observability_service import record_audit, request_id_from

router = APIRouter(tags=["application"])


def _feedback_rows(
    db: Session,
    rows,
    *,
    include_private: bool = True,
) -> list[FeedbackOut]:
    items = list(rows)
    if not items:
        return []
    event_ids = {row.event_id for row in items}
    user_ids = {row.user_id for row in items}
    titles = dict(db.execute(select(Event.id, Event.title).where(Event.id.in_(event_ids))).all())
    users = {
        user_id: (email, full_name)
        for user_id, email, full_name in db.execute(
            select(User.id, User.email, User.full_name).where(User.id.in_(user_ids))
        ).all()
    }
    result = []
    for row in items:
        email, full_name = users.get(row.user_id, (None, None))
        result.append(
            FeedbackOut.model_validate(row).model_copy(
                update={
                    "event_title": titles.get(row.event_id),
                    "user_email": email if include_private else None,
                    "user_name": (
                        full_name
                        if include_private
                        else (full_name or "Verified attendee")
                    ),
                }
            )
        )
    return result


@router.get("/api/saved-events", response_model=list[SavedEventOut])
def saved_events(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return list(db.scalars(select(SavedEvent).where(SavedEvent.user_id == user.id).order_by(SavedEvent.created_at.desc())))


@router.post("/api/saved-events/{event_id}", response_model=SavedEventOut, status_code=201)
def add_saved_event(event_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return save_event(db, user, event_id)


@router.delete("/api/saved-events/{event_id}", status_code=204)
def delete_saved_event(event_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    remove_event(db, user, event_id)


@router.post("/api/feedback", response_model=FeedbackOut, status_code=201)
def add_feedback(
    data: FeedbackCreate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    row = submit_feedback(db, user, data)
    record_audit(
        db,
        user=user,
        action="feedback.create",
        resource_type="feedback",
        resource_id=row.id,
        request_id=request_id_from(request),
        details={"event_id": str(data.event_id)},
    )
    return _feedback_rows(db, [row])[0]


@router.get("/api/feedback/me", response_model=list[FeedbackOut])
def my_feedback(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.scalars(select(Feedback).where(Feedback.user_id == user.id).order_by(Feedback.created_at.desc())).all()
    return _feedback_rows(db, rows)


@router.get("/api/events/{event_id}/feedback", response_model=list[FeedbackOut])
def event_feedback(event_id: UUID, db: Session = Depends(get_db)):
    rows = db.scalars(select(Feedback).where(Feedback.event_id == event_id).order_by(Feedback.created_at.desc())).all()
    return _feedback_rows(db, rows, include_private=False)


@router.get("/api/feedback", response_model=list[FeedbackOut])
def all_feedback(db: Session = Depends(get_db), _: User = Depends(require_admin)):
    rows = db.scalars(select(Feedback).order_by(Feedback.created_at.desc())).all()
    return _feedback_rows(db, rows)


@router.patch("/api/feedback/{feedback_id}", response_model=FeedbackOut)
def reply_feedback(
    feedback_id: UUID,
    data: FeedbackReply,
    request: Request,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    row = db.get(Feedback, feedback_id)
    if not row:
        raise HTTPException(404, "Feedback not found")
    row.reply = data.reply.strip() or None; db.commit(); db.refresh(row)
    record_audit(
        db,
        user=admin,
        action="feedback.reply",
        resource_type="feedback",
        resource_id=row.id,
        request_id=request_id_from(request),
    )
    return _feedback_rows(db, [row])[0]


@router.delete("/api/feedback/{feedback_id}", status_code=204)
def delete_feedback(
    feedback_id: UUID,
    request: Request,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    row = db.get(Feedback, feedback_id)
    if not row: raise HTTPException(404, "Feedback not found")
    db.delete(row); db.commit()
    record_audit(
        db,
        user=admin,
        action="feedback.delete",
        resource_type="feedback",
        resource_id=feedback_id,
        request_id=request_id_from(request),
    )


@router.get("/api/notifications", response_model=list[NotificationOut])
def notifications(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return list(db.scalars(select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc()).limit(100)))


@router.get("/api/notifications/unread-count")
def unread_count(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return {"count": db.scalar(select(func.count()).select_from(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None))) or 0}


@router.patch("/api/notifications/{notification_id}/read", response_model=NotificationOut)
def mark_notification(notification_id: UUID, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    row = db.scalar(select(Notification).where(Notification.id == notification_id, Notification.user_id == user.id))
    if not row: raise HTTPException(404, "Notification not found")
    from datetime import datetime, timezone
    row.read_at = datetime.now(timezone.utc); db.commit(); db.refresh(row); return row


@router.post("/api/notifications/read-all", status_code=204)
def mark_all_notifications(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    from datetime import datetime, timezone
    rows = db.scalars(select(Notification).where(Notification.user_id == user.id, Notification.read_at.is_(None))).all()
    for row in rows: row.read_at = datetime.now(timezone.utc)
    db.commit()


def _ticket_out(ticket, registration, event, checked_in_at=None):
    return TicketOut(id=ticket.id, registration_id=registration.id, public_code=ticket.public_code, event_id=event.id, event_title=event.title, starts_at=event.starts_at, ends_at=event.ends_at, venue=event.venue.name, status=registration.status.value, checked_in_at=checked_in_at)


@router.get("/api/tickets/me", response_model=list[TicketOut])
def my_tickets(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.execute(select(Ticket, Registration, Event, Attendance.checked_in_at).join(Registration, Ticket.registration_id == Registration.id).join(Event, Registration.event_id == Event.id).outerjoin(Attendance, Attendance.ticket_id == Ticket.id).where(Registration.user_id == user.id).order_by(Registration.registered_at.desc())).all()
    return [_ticket_out(t, r, e, checked) for t, r, e, checked in rows]


@router.get("/api/events/{event_id}/tickets", response_model=list[TicketOut])
def event_tickets(event_id: UUID, db: Session = Depends(get_db), _: User = Depends(require_admin)):
    rows = db.execute(select(Ticket, Registration, Event, Attendance.checked_in_at).join(Registration, Ticket.registration_id == Registration.id).join(Event, Registration.event_id == Event.id).outerjoin(Attendance, Attendance.ticket_id == Ticket.id).where(Event.id == event_id).order_by(Registration.registered_at)).all()
    return [_ticket_out(t, r, e, checked) for t, r, e, checked in rows]


@router.post("/api/tickets/{code}/check-in", response_model=AttendanceOut)
def check_in_ticket(
    code: str,
    request: Request,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    attendance = check_in(db, code, admin)
    record_audit(
        db,
        user=admin,
        action="ticket.check_in",
        resource_type="ticket",
        resource_id=attendance.ticket_id,
        request_id=request_id_from(request),
        details={"public_code_suffix": code[-4:]},
    )
    return attendance
