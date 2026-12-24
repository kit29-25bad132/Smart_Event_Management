import re
from urllib.parse import urlsplit

from pydantic import BaseModel, EmailStr, Field, field_validator


class UserUpdate(BaseModel):
    email: EmailStr | None = None
    password: str | None = Field(default=None, min_length=8, max_length=128)
    full_name: str | None = Field(default=None, max_length=200)
    phone: str | None = Field(default=None, max_length=32)
    avatar_url: str | None = Field(default=None, max_length=1_000_000)

    @field_validator("avatar_url")
    @classmethod
    def validate_avatar_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        if cleaned.startswith("data:"):
            if not re.fullmatch(
                r"data:image/(?:png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+",
                cleaned,
            ):
                raise ValueError("avatar_url must be a base64 PNG, JPEG or WebP image")
            return cleaned
        parsed = urlsplit(cleaned)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ValueError("avatar_url must be an http(s) URL or an image data URL")
        return cleaned
