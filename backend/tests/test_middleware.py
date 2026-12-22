from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.middleware import (
    RateLimitMiddleware,
    RequestContextMiddleware,
    SecurityHeadersMiddleware,
)


def _client(*, window_seconds=60, auth_requests=2):
    app = FastAPI()

    @app.get("/api/auth/test")
    async def auth_test():
        return {"ok": True}

    @app.get("/api/events")
    async def events():
        return {"items": []}

    app.add_middleware(
        RateLimitMiddleware,
        enabled=True,
        window_seconds=window_seconds,
        default_requests=100,
        auth_requests=auth_requests,
        ai_requests=5,
        trust_proxy_headers=False,
    )
    app.add_middleware(
        SecurityHeadersMiddleware,
        enabled=True,
        production=True,
    )
    app.add_middleware(RequestContextMiddleware)
    return TestClient(app)


def test_request_id_is_accepted_when_safe_and_replaced_when_unsafe():
    client = _client()
    accepted = client.get("/api/events", headers={"X-Request-ID": "trace-123"})
    assert accepted.headers["X-Request-ID"] == "trace-123"

    unsafe = client.get("/api/events", headers={"X-Request-ID": "<script>alert(1)</script>"})
    assert unsafe.headers["X-Request-ID"] != "<script>alert(1)</script>"
    assert len(unsafe.headers["X-Request-ID"]) == 32


def test_security_headers_are_applied_in_production():
    response = _client().get("/api/events")
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
    assert response.headers["Referrer-Policy"] == "strict-origin-when-cross-origin"
    assert response.headers["Strict-Transport-Security"].startswith("max-age=")


def test_rate_limit_returns_retry_after_and_envelope():
    client = _client(window_seconds=60, auth_requests=2)
    assert client.get("/api/auth/test").status_code == 200
    assert client.get("/api/auth/test").status_code == 200
    limited = client.get("/api/auth/test")
    assert limited.status_code == 429
    assert int(limited.headers["Retry-After"]) >= 1
    body = limited.json()["error"]
    assert body["code"] == "RATE_LIMITED"
    assert body["request_id"] == limited.headers["X-Request-ID"]
