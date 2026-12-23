from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.core.dependencies import require_admin
from app.db.session import get_db
from app.models import User
from app.schemas.observability import AuditLogListOut, AuditLogOut
from app.services.observability_service import list_audit_logs

router = APIRouter(prefix="/api/audit-logs", tags=["audit"])


@router.get("", response_model=AuditLogListOut)
def list_logs(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    rows, total = list_audit_logs(db, limit=limit, offset=offset)
    return AuditLogListOut(
        items=[AuditLogOut.model_validate(row) for row in rows],
        total=total,
    )
