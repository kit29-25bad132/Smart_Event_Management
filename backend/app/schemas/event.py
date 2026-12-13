
from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, model_validator

from app.models.event import EventStatus


class EventCreate(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    description: str | None = None
    venue_id: UUID
    starts_at: datetime
    ends_at: datetime
    capacity: int = Field(gt=0)
    status: EventStatus = EventStatus.DRAFT

    @model_validator(mode="after")
    def valid_times(self):
        if (
            self.starts_at.tzinfo is None
            or self.starts_at.utcoffset() is None
            or self.ends_at.tzinfo is None
            or self.ends_at.utcoffset() is None
        ):
            raise ValueError(
                "Event timestamps must include a timezone"
            )

        if self.starts_at >= self.ends_at:
            raise ValueError(
                "starts_at must be before ends_at"
            )

        return self


class EventUpdate(BaseModel):
    title: str | None = Field(
        default=None,
        min_length=1,
        max_length=200,
    )
    description: str | None = None
    venue_id: UUID | None = None
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    capacity: int | None = Field(default=None, gt=0)
    status: EventStatus | None = None


class EventOut(EventCreate):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    created_by: UUID
    venue: str | None = None

    @model_validator(mode="before")
    @classmethod
    def expose_venue_name(cls, value):
        if hasattr(value, "venue"):
            return {
                field: getattr(value, field)
                for field in ("id", "created_by", "venue_id", "title", "description", "starts_at", "ends_at", "capacity", "status")
            } | {"venue": value.venue.name if value.venue else None}
        return value
