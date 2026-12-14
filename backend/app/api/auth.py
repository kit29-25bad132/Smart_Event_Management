
from fastapi import APIRouter, Depends, Form
from fastapi.security import OAuth2PasswordRequestForm
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.core.dependencies import get_current_user
from app.schemas.auth import RegisterRequest, LoginRequest
from app.schemas.common import TokenResponse, UserOut
from app.services.auth_service import register, login
from app.core.turnstile import verify_turnstile

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=201)
def register_api(
    data: RegisterRequest,
    db: Session = Depends(get_db),
):
    verify_turnstile(data.turnstile_token)
    user, token = register(db, data.email, data.password)
    return {"access_token": token, "user": user}


@router.post("/login", response_model=TokenResponse)
def login_api(
    data: LoginRequest,
    db: Session = Depends(get_db),
):
    verify_turnstile(data.turnstile_token)
    user, token = login(db, data.email, data.password)
    return {"access_token": token, "user": user}


@router.post("/token")
def swagger_token(
    form_data: OAuth2PasswordRequestForm = Depends(),
    turnstile_token: str | None = Form(default=None),
    db: Session = Depends(get_db),
):
    verify_turnstile(turnstile_token)
    user, token = login(
        db,
        form_data.username,
        form_data.password,
    )

    return {
        "access_token": token,
        "token_type": "bearer",
    }


@router.get("/me", response_model=UserOut)
def me(user=Depends(get_current_user)):
    return user
