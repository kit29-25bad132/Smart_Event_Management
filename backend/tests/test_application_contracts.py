from datetime import datetime, timezone
from types import SimpleNamespace
from uuid import uuid4

import httpx
import pytest
from fastapi import HTTPException

from app.core.config import Settings, get_settings
from app.core.turnstile import verify_turnstile
from app.schemas.event import EventOut


def test_turnstile_enabled_requires_a_token(monkeypatch):
    monkeypatch.setenv("TURNSTILE_ENABLED", "true")
    monkeypatch.setenv("TURNSTILE_SECRET_KEY", "local-test-secret")
    get_settings.cache_clear()
    try:
        with pytest.raises(HTTPException) as exc:
            verify_turnstile(None)
        assert exc.value.status_code == 400
    finally:
        get_settings.cache_clear()


def test_turnstile_success_uses_server_side_siteverify(monkeypatch):
    monkeypatch.setenv("TURNSTILE_ENABLED", "true")
    monkeypatch.setenv("TURNSTILE_SECRET_KEY", "local-test-secret")
    get_settings.cache_clear()
    monkeypatch.setattr(httpx, "post", lambda *args, **kwargs: SimpleNamespace(status_code=200, json=lambda: {"success": True}))
    try:
        verify_turnstile("server-validated-token")
    finally:
        get_settings.cache_clear()


def test_production_rejects_cloudflare_test_secret():
    with pytest.raises(ValueError, match="test credentials"):
        Settings(
            environment="production",
            jwt_secret_key="integration-test-secret-abcdefghijklmnopqrstuvwxyz-123456",
            turnstile_enabled=True,
            turnstile_secret_key="1x0000000000000000000000000000000AA",
        )


def test_event_response_exposes_venue_name_without_public_venue_lookup():
    event = SimpleNamespace(
        id=uuid4(), created_by=uuid4(), venue_id=uuid4(), title="Event", description="Description",
        starts_at=datetime(2026, 12, 20, 10, tzinfo=timezone.utc), ends_at=datetime(2026, 12, 20, 11, tzinfo=timezone.utc), capacity=10,
        status="PUBLISHED", venue=SimpleNamespace(name="Hall A"),
    )
    assert EventOut.model_validate(event).venue == "Hall A"
