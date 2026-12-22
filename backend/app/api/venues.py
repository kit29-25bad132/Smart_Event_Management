from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_admin
from app.db.session import get_db
from app.schemas.venue import VenueCreate, VenueOut, VenueUpdate
from app.services import venue_service

router = APIRouter(prefix="/api/venues", tags=["venues"])


@router.post("", response_model=VenueOut, status_code=201)
def create(
    data: VenueCreate,
    db: Session = Depends(get_db),
    _: object = Depends(require_admin),
):
    return venue_service.create(db, data)


@router.get("", response_model=list[VenueOut])
def list_venues(
    db: Session = Depends(get_db),
    _: object = Depends(get_current_user),
):
    return venue_service.list_active(db)


@router.get("/{venue_id}", response_model=VenueOut)
def get(
    venue_id: UUID,
    db: Session = Depends(get_db),
    _: object = Depends(get_current_user),
):
    return venue_service.get(db, venue_id)


@router.patch("/{venue_id}", response_model=VenueOut)
def update(
    venue_id: UUID,
    data: VenueUpdate,
    db: Session = Depends(get_db),
    _: object = Depends(require_admin),
):
    return venue_service.update(db, venue_id, data)


@router.get("/{venue_id}/availability")
def availability(
    venue_id: UUID,
    starts_at: datetime = Query(...),
    ends_at: datetime = Query(...),
    db: Session = Depends(get_db),
    _: object = Depends(get_current_user),
):
    if starts_at.tzinfo is None or ends_at.tzinfo is None:
        raise HTTPException(422, "Availability range must include a timezone")
    if starts_at >= ends_at:
        raise HTTPException(422, "Invalid time range")
    result = venue_service.availability(db, venue_id, starts_at, ends_at)
    result["conflicts"] = [
        {
            "id": event.id,
            "title": event.title,
            "starts_at": event.starts_at,
            "ends_at": event.ends_at,
        }
        for event in result["conflicts"]
    ]
    return result
