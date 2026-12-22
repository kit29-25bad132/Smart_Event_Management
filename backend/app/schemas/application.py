from datetime import datetime
from uuid import UUID
from pydantic import BaseModel, ConfigDict, Field


class SavedEventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    event_id: UUID
    created_at: datetime


class FeedbackCreate(BaseModel):
    event_id: UUID
    overall_rating: int = Field(ge=1, le=5)
    organization_rating: int = Field(ge=1, le=5)
    venue_rating: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=4000)


class FeedbackOut(FeedbackCreate):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    user_id: UUID
    reply: str | None = None
    created_at: datetime
    updated_at: datetime
    event_title: str | None = None
    user_name: str | None = None
    user_email: str | None = None


class FeedbackReply(BaseModel):
    reply: str = Field(max_length=4000)


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: UUID
    kind: str
    text: str
    href: str | None
    read_at: datetime | None
    created_at: datetime


class TicketOut(BaseModel):
    id: UUID
    registration_id: UUID
    public_code: str
    event_id: UUID
    event_title: str
    starts_at: datetime
    ends_at: datetime
    venue: str
    status: str
    checked_in_at: datetime | None = None


class AttendanceOut(BaseModel):
    ticket_id: UUID
    checked_in_at: datetime
