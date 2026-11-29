"""Validated adapters for the existing event services."""

from uuid import UUID

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.core.dependencies import require_admin
from app.models import EventStatus, User
from app.schemas.event import EventCreate, EventOut
from app.services import event_service


class SearchEvents(BaseModel):
    model_config = ConfigDict(extra="forbid")
    q: str | None = Field(default=None, max_length=200)
    status: EventStatus | None = None
    venue_id: UUID | None = None
    page: int = Field(default=1, ge=1, le=10_000)
    page_size: int = Field(default=20, ge=1, le=100)


class EventDetails(BaseModel):
    model_config = ConfigDict(extra="forbid")
    event_id: UUID


class CreateEvent(EventCreate):
    model_config = ConfigDict(extra="forbid")
    starts_at: AwareDatetime
    ends_at: AwareDatetime


def search_events(db: Session, user: User, args: SearchEvents) -> dict:
    events, total = event_service.search(db, **args.model_dump())
    return {
        "events": [EventOut.model_validate(event).model_dump(mode="json") for event in events],
        "total": total,
    }


def get_event_details(db: Session, user: User, args: EventDetails) -> dict:
    event = event_service.get(db, args.event_id)
    return EventOut.model_validate(event).model_dump(mode="json")


def create_event(db: Session, user: User, args: CreateEvent) -> dict:
    require_admin(user)
    event = event_service.create(db, args, user.id)
    return EventOut.model_validate(event).model_dump(mode="json")


TOOLS = {
    "search_events": (SearchEvents, search_events, "Search published events by title or venue."),
    "get_event_details": (EventDetails, get_event_details, "Get a published event by its UUID."),
    "create_event": (
        CreateEvent,
        create_event,
        "Create an event with explicit details and timezone-aware timestamps. Defaults to draft.",
    ),
}
