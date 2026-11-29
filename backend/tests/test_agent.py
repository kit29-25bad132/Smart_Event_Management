from unittest.mock import Mock
from uuid import uuid4

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.agent.graph import ToolCall, run_agent
from app.agent.model import ChatCompletionsSelector
from app.api import agent
from app.core.dependencies import get_current_user
from app.db.session import get_db
from app.main import app
from app.models import User, UserRole
from app.services import event_service


@pytest.fixture
def event():
    return {
        "id": uuid4(), "title": "Python Workshop", "venue_id": uuid4(),
        "starts_at": "2027-01-01T10:00:00Z", "ends_at": "2027-01-01T12:00:00Z",
        "capacity": 20, "status": "PUBLISHED", "created_by": uuid4(),
    }


@pytest.mark.parametrize("name", ["search_events", "get_event_details", "create_event"])
def test_agent_calls_existing_service(monkeypatch, event, name):
    admin = User(id=event["created_by"], role=UserRole.ADMIN)
    db = Mock(spec=Session)
    selector = Mock()
    args = {
        "search_events": {"q": "Python"},
        "get_event_details": {"event_id": str(event["id"])},
        "create_event": {k: v for k, v in event.items() if k not in {"id", "created_by"}},
    }[name]
    selector.select.return_value = ToolCall(name=name, arguments=args)
    service_name = {"search_events": "search", "get_event_details": "get", "create_event": "create"}[name]
    service = Mock(return_value=([event], 1) if service_name == "search" else event)
    monkeypatch.setattr(event_service, service_name, service)

    result = run_agent("Event request", admin, db, selector, allow_create=name == "create_event")

    service.assert_called_once()
    assert service.call_args.args[0] is db
    if name == "create_event":
        assert service.call_args.args[2] == admin.id
        assert "Created event" in result["final_response"]
    assert result["intent"] == name
    assert result["tool_results"]
    assert event["title"] in result["final_response"]


@pytest.mark.parametrize("role,allow_create", [(UserRole.USER, True), (UserRole.ADMIN, False)])
def test_create_is_gated(monkeypatch, role, allow_create):
    create = Mock()
    monkeypatch.setattr(event_service, "create", create)
    selector = Mock()
    selector.select.return_value = ToolCall(name="create_event", arguments={})
    state = run_agent("Create an event", User(id=uuid4(), role=role), Mock(spec=Session),
                      selector, allow_create=allow_create)
    assert state["tool_results"] == []
    assert "create_event" not in {tool["name"] for tool in selector.select.call_args.args[1]}
    create.assert_not_called()


def test_missing_event_and_invalid_id(monkeypatch):
    service = Mock(side_effect=HTTPException(404, "Event not found"))
    monkeypatch.setattr(event_service, "get", service)
    selector = Mock()
    db = Mock(spec=Session)
    user = User(id=uuid4(), role=UserRole.USER)
    selector.select.return_value = ToolCall(name="get_event_details", arguments={"event_id": "bad"})
    assert "event_id" in run_agent("Details", user, db, selector)["final_response"]
    service.assert_not_called()

    selector.select.return_value.arguments["event_id"] = str(uuid4())
    assert run_agent("Details", user, db, selector)["final_response"] == "Event not found"
    db.rollback.assert_called_once()


def test_http_model_adapter_reports_provider_failure(monkeypatch):
    monkeypatch.setattr(httpx, "post", Mock(side_effect=httpx.ReadTimeout("Timed out")))
    selector = ChatCompletionsSelector("https://example.test/v1/chat/completions", "test", None)
    result = run_agent("Find events", User(id=uuid4(), role=UserRole.USER), Mock(spec=Session), selector)
    assert result["tool_results"] == []
    assert "temporarily unavailable" in result["final_response"]


def test_agent_endpoint_requires_authentication():
    with TestClient(app) as client:
        assert client.post("/api/agent/chat", json={"message": "Find events"}).status_code == 401


def test_agent_endpoint_uses_authenticated_role(monkeypatch):
    monkeypatch.setitem(app.dependency_overrides, get_current_user,
                        lambda: User(id=uuid4(), role=UserRole.USER))
    monkeypatch.setitem(app.dependency_overrides, get_db, lambda: Mock(spec=Session))
    selector = Mock()
    monkeypatch.setattr(agent, "get_selector", selector)

    with TestClient(app) as client:
        response = client.post("/api/agent/chat", json={"message": "Create event", "allow_create": True})
    assert response.status_code == 403
    selector.assert_not_called()


def test_http_model_adapter_parses_a_structured_call(monkeypatch):
    response = httpx.Response(200, request=httpx.Request("POST", "https://example.test"), json={
        "choices": [{"message": {"tool_calls": [{
            "type": "function",
            "function": {"name": "search_events", "arguments": '{"q": "Python"}'},
        }]}}],
    })
    post = Mock(return_value=response)
    monkeypatch.setattr(httpx, "post", post)
    selector = ChatCompletionsSelector("https://example.test/v1/chat/completions", "test", None)

    call = selector.select("Find Python events", [{"name": "search_events"}])

    assert call == ToolCall(name="search_events", arguments={"q": "Python"})
    assert post.call_args.kwargs["json"]["tools"][0]["function"]["name"] == "search_events"
