import httpx
from fastapi import HTTPException, status

from app.core.config import get_settings

VERIFY_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify"


def verify_turnstile(token: str | None) -> None:
    """Validate auth Turnstile tokens server-side when enabled.

    Development and automated tests may explicitly disable Turnstile. Production
    settings reject startup unless a real secret and enabled verification exist.
    """
    settings = get_settings()
    if not settings.turnstile_enabled:
        return
    if not token:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Human verification is required")
    secret = settings.turnstile_secret_key.get_secret_value() if settings.turnstile_secret_key else ""
    try:
        response = httpx.post(
            VERIFY_URL,
            data={"secret": secret, "response": token},
            timeout=5.0,
        )
        result = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise HTTPException(status_code=503, detail="Human verification is temporarily unavailable") from exc
    if response.status_code != 200 or result.get("success") is not True:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Human verification failed")
