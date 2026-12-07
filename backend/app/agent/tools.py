
"""Validated adapters for the existing event services.

The LLM supplies operation arguments only. Authenticated identity and role
are always obtained from the backend's current User object.
"""

from uuid import UUID

from pydantic import (
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    model_validator,
)
from sqlalchemy.orm import Session

from app.core.dependencies import require_admin
from app.models import EventStatus, User
from app.schemas.event import EventCreate, EventOut
from app.schemas.registration import RegistrationOut
from app.services import event_service, registration_service, venue_service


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


class UpdateEventArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")

    event_id: UUID
    title: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = None
    venue_id: UUID | None = None
    starts_at: AwareDatetime | None = None
    ends_at: AwareDatetime | None = None
    capacity: int | None = Field(default=None, gt=0)
    status: EventStatus | None = None

    @model_validator(mode="after")
    def require_an_update(self):
        if not self.model_fields_set.intersection({
            "title", "description", "venue_id", "starts_at",
            "ends_at", "capacity", "status",
        }):
            raise ValueError("Provide at least one event field to update")
        return self


class CancelEventArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")

    event_id: UUID


class CheckVenueAvailabilityArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")

    venue_id: UUID
    starts_at: AwareDatetime
    ends_at: AwareDatetime

    @model_validator(mode="after")
    def valid_range(self):
        if self.starts_at >= self.ends_at:
            raise ValueError("starts_at must be before ends_at")
        return self


class RegisterParticipantArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")

    event_id: UUID


class CancelRegistrationArgs(BaseModel):
    model_config = ConfigDict(extra="forbid")

    event_id: UUID


def search_events(db: Session, user: User, args: SearchEvents) -> dict:
    events, total = event_service.search(db, **args.model_dump())
    return {
        "events": [
            EventOut.model_validate(event).model_dump(mode="json")
            for event in events
        ],
        "total": total,
    }


def get_event_details(db: Session, user: User, args: EventDetails) -> dict:
    event = event_service.get(db, args.event_id)
    return EventOut.model_validate(event).model_dump(mode="json")


def create_event(db: Session, user: User, args: CreateEvent) -> dict:
    require_admin(user)
    event = event_service.create(db, args, user.id)
    return EventOut.model_validate(event).model_dump(mode="json")


def update_event(db: Session, user: User, args: UpdateEventArgs) -> dict:
    require_admin(user)

    update_data = args.model_dump(
        exclude_unset=True,
        exclude={"event_id"},
    )
    event = event_service.update(db, args.event_id, update_data)
    return EventOut.model_validate(event).model_dump(mode="json")


def cancel_event(db: Session, user: User, args: CancelEventArgs) -> dict:
    require_admin(user)

    event = event_service.cancel(db, args.event_id)
    return EventOut.model_validate(event).model_dump(mode="json")


def check_venue_availability(
    db: Session,
    user: User,
    args: CheckVenueAvailabilityArgs,
) -> dict:
    result = venue_service.availability(
        db,
        args.venue_id,
        args.starts_at,
        args.ends_at,
    )

    return {
        "available": result["available"],
        "conflicts": [
            EventOut.model_validate(event).model_dump(mode="json")
            for event in result["conflicts"]
        ],
    }


def register_participant(
    db: Session,
    user: User,
    args: RegisterParticipantArgs,
) -> dict:
    # The participant is always the authenticated user.
    registration = registration_service.register(
        db,
        args.event_id,
        user,
    )
    return RegistrationOut.model_validate(registration).model_dump(mode="json")


def cancel_registration(
    db: Session,
    user: User,
    args: CancelRegistrationArgs,
) -> dict:
    # This only cancels the authenticated user's own registration.
    registration = registration_service.cancel(
        db,
        args.event_id,
        user,
    )
    return RegistrationOut.model_validate(registration).model_dump(mode="json")


TOOLS = {
    "search_events": (
        SearchEvents,
        search_events,
        "Search published events by title or venue.",
    ),
    "get_event_details": (
        EventDetails,
        get_event_details,
        "Get a published event by its UUID.",
    ),
    "create_event": (
        CreateEvent,
        create_event,
        "Create an event with explicit details and timezone-aware timestamps. Defaults to draft.",
    ),
    "update_event": (
        UpdateEventArgs,
        update_event,
        "Update an existing event. Administrator access is required.",
    ),
    "cancel_event": (
        CancelEventArgs,
        cancel_event,
        "Cancel an event. Administrator access and explicit user confirmation are required.",
    ),
    "check_venue_availability": (
        CheckVenueAvailabilityArgs,
        check_venue_availability,
        "Check whether a venue is available during a timezone-aware date and time range.",
    ),
    "register_participant": (
        RegisterParticipantArgs,
        register_participant,
        "Register the authenticated user for an event.",
    ),
    "cancel_registration": (
        CancelRegistrationArgs,
        cancel_registration,
        "Cancel the authenticated user's own registration. Explicit user confirmation is required.",
    ),
}
