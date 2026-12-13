"""Create a local administrator without placing a password in shell history."""
import getpass

from sqlalchemy import select

from app.core.config import get_settings
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import User, UserRole


def main():
    settings = get_settings()
    if settings.environment.lower() == "production":
        raise SystemExit("Refusing local admin bootstrap in production")
    email = input("Administrator email: ").strip().lower()
    password = getpass.getpass("Administrator password: ")
    confirm = getpass.getpass("Confirm password: ")
    if not email or password != confirm or len(password) < 8:
        raise SystemExit("Email is required and passwords must match with at least 8 characters")
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        if user:
            user.role = UserRole.ADMIN
            user.is_active = True
        else:
            db.add(User(email=email, password_hash=hash_password(password), role=UserRole.ADMIN))
        db.commit()
    print(f"Administrator ready: {email}")


if __name__ == "__main__":
    main()
