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
            _env_file=None,
            environment="production",
            jwt_secret_key="integration-test-secret-abcdefghijklmnopqrstuvwxyz-123456",
            turnstile_enabled=True,
            turnstile_secret_key="1x0000000000000000000000000000000AA",
            rate_limit_enabled=True,
        )


def test_production_requires_rate_limit_enabled():
    with pytest.raises(ValueError, match="RATE_LIMIT_ENABLED"):
        Settings(
            _env_file=None,
            environment="production",
            jwt_secret_key="integration-test-secret-abcdefghijklmnopqrstuvwxyz-123456",
            turnstile_enabled=True,
            turnstile_secret_key="real-production-turnstile-secret",
            rate_limit_enabled=False,
        )


def test_production_hardening_accepts_valid_configuration():
    settings = Settings(
        _env_file=None,
        environment="production",
        jwt_secret_key="integration-test-secret-abcdefghijklmnopqrstuvwxyz-123456",
        turnstile_enabled=True,
        turnstile_secret_key="real-production-turnstile-secret",
        rate_limit_enabled=True,
        rag_embedding_provider="openai_compatible",
        rag_embedding_endpoint="https://embeddings.example.com/v1/embeddings",
        rag_embedding_model="embedding-model",
    )
    assert settings.rate_limit_enabled is True


@pytest.mark.parametrize(
    "field,value",
    [
        ("agent_model_endpoint", "http://models.example.com/v1/chat/completions"),
        ("rag_embedding_endpoint", "http://embeddings.example.com/v1/embeddings"),
        ("rag_ollama_endpoint", "http://localhost:11434/api/embeddings"),
    ],
)
def test_production_rejects_plaintext_provider_endpoints(field, value):
    options = {
        "_env_file": None,
        "environment": "production",
        "jwt_secret_key": "integration-test-secret-abcdefghijklmnopqrstuvwxyz-123456",
        "turnstile_enabled": True,
        "turnstile_secret_key": "real-production-turnstile-secret",
        "rate_limit_enabled": True,
        field: value,
    }
    if field == "rag_embedding_endpoint":
        options.update(
            rag_embedding_provider="openai_compatible",
            rag_embedding_model="embedding-model",
        )
    with pytest.raises(ValueError, match="must use https in production"):
        Settings(**options)


def test_database_url_is_normalized_for_psycopg():
    settings = Settings(
        _env_file=None,
        jwt_secret_key="a" * 64,
        database_url="postgres://user:pass@db.example.com:5432/app",
    )
    assert settings.database_url == "postgresql+psycopg://user:pass@db.example.com:5432/app"


def test_empty_optional_values_are_treated_as_none():
    settings = Settings(
        _env_file=None,
        jwt_secret_key="a" * 64,
        agent_model_endpoint="",
        agent_model="",
        rag_openai_api_key="",
    )
    assert settings.agent_model_endpoint is None
    assert settings.agent_model is None
    assert settings.rag_openai_api_key is None


def test_openai_compatible_embedding_requires_endpoint_and_model():
    with pytest.raises(ValueError, match="RAG_EMBEDDING_ENDPOINT"):
        Settings(
            _env_file=None,
            jwt_secret_key="a" * 64,
            rag_embedding_provider="openai_compatible",
        )
    settings = Settings(
        _env_file=None,
        jwt_secret_key="a" * 64,
        rag_embedding_provider="openai_compatible",
        rag_embedding_endpoint="https://embeddings.example.com/v1/embeddings",
        rag_embedding_model="embed-model",
    )
    assert settings.rag_embedding_provider == "openai_compatible"


def test_event_response_exposes_venue_name_without_public_venue_lookup():
    event = SimpleNamespace(
        id=uuid4(), created_by=uuid4(), venue_id=uuid4(), title="Event", description="Description",
        starts_at=datetime(2026, 12, 20, 10, tzinfo=timezone.utc), ends_at=datetime(2026, 12, 20, 11, tzinfo=timezone.utc), capacity=10,
        status="PUBLISHED", venue=SimpleNamespace(name="Hall A"),
    )
    assert EventOut.model_validate(event).venue == "Hall A"
