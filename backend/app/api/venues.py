from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user, require_admin
from app.db.session import get_db
from app.models import User
from app.schemas.venue import VenueCreate, VenueOut, VenueUpdate
from app.services import venue_service
from app.services.observability_service import record_audit, request_id_from

router = APIRouter(prefix="/api/venues", tags=["venues"])


@router.post("", response_model=VenueOut, status_code=201)
def create(
    data: VenueCreate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
):
    venue = venue_service.create(db, data)
    record_audit(
        db,
        user=user,
        action="venue.create",
        resource_type="venue",
        resource_id=venue.id,
        request_id=request_id_from(request),
        details={"name": venue.name},
    )
    return venue


@router.get("", response_model=list[VenueOut])
def list_venues(
    db: Session = Depends(get_db),
):
    return venue_service.list_active(db)


@router.get("/{venue_id}", response_model=VenueOut)
def get(
    venue_id: UUID,
    db: Session = Depends(get_db),
):
    return venue_service.get(db, venue_id)


@router.patch("/{venue_id}", response_model=VenueOut)
def update(
    venue_id: UUID,
    data: VenueUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(require_admin),
):
    venue = venue_service.update(db, venue_id, data)
    record_audit(
        db,
        user=user,
        action="venue.update",
        resource_type="venue",
        resource_id=venue.id,
        request_id=request_id_from(request),
        details={"name": venue.name, "fields": sorted(data.model_fields_set)},
    )
    return venue


@router.get("/{venue_id}/availability")
def availability(
    venue_id: UUID,
    starts_at: datetime = Query(...),
    ends_at: datetime = Query(...),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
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
