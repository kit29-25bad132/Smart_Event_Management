from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from fastapi import HTTPException
from app.db.session import get_db
from app.core.dependencies import get_current_user, require_admin
from app.core.security import hash_password
from app.models import User
from app.schemas.common import UserOut
from app.schemas.user import UserUpdate
router = APIRouter(prefix="/api/users", tags=["users"])
@router.get("", response_model=list[UserOut])
def list_users(db: Session = Depends(get_db), _: User = Depends(require_admin)): return list(db.scalars(select(User).order_by(User.created_at)))
@router.get("/me", response_model=UserOut)
def profile(user=Depends(get_current_user)): return user
@router.patch("/me", response_model=UserOut)
def update_profile(data: UserUpdate, user=Depends(get_current_user), db: Session = Depends(get_db)):
    if data.email is not None:
        normalized = data.email.lower().strip()
        existing = db.scalar(select(User).where(User.email == normalized, User.id != user.id))
        if existing: raise HTTPException(409, "Email is already registered")
        user.email = normalized
    if data.password is not None: user.password_hash = hash_password(data.password)
    if data.full_name is not None: user.full_name = data.full_name.strip() or None
    if data.phone is not None: user.phone = data.phone.strip() or None
    if data.avatar_url is not None: user.avatar_url = data.avatar_url
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "Email is already registered") from exc
    db.refresh(user); return user
