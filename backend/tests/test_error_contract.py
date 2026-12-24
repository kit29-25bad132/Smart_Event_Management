from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)

def test_validation_errors_use_standard_envelope():
    response = client.post("/api/auth/register", json={"email": "not-an-email", "password": "x"})
    assert response.status_code == 422
    assert set(response.json()["error"]) == {"code", "message", "request_id", "details"}

def test_missing_token_uses_standard_envelope():
    response = client.get("/api/auth/me")
    assert response.status_code == 401
    assert response.json()["error"]["code"] == "HTTP_401"


def test_validation_errors_do_not_echo_sensitive_input():
    secret = "SuperSecretValue123!"
    response = client.post("/api/auth/register", json={"email": "not-an-email", "password": secret})
    assert response.status_code == 422
    assert secret not in response.text
    assert "input" not in response.json()["error"]["details"][0]


def test_request_id_and_security_headers_are_returned():
    response = client.get("/api/health", headers={"X-Request-ID": "client-request-123"})
    assert response.status_code == 200
    assert response.headers["X-Request-ID"] == "client-request-123"
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["X-Frame-Options"] == "DENY"
