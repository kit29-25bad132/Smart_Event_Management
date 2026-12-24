from unittest.mock import Mock
from uuid import uuid4

from app.agent.tools import TOOLS
from app.agent.rag_tools import PolicyQuestion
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

@pytest.mark.parametrize(
    "message,role,expected_intent",
    [
        (
            f"CONFIRM CANCEL EVENT {uuid4()}",
            UserRole.ADMIN,
            "cancel_event",
        ),
        (
            f"CONFIRM CANCEL REGISTRATION {uuid4()}",
            UserRole.USER,
            "cancel_registration",
        ),
    ],
)
def test_confirmation_endpoint_does_not_initialize_selector(
    monkeypatch,
    message,
    role,
    expected_intent,
):
    user = User(id=uuid4(), role=role)
    db = Mock(spec=Session)

    monkeypatch.setitem(
        app.dependency_overrides,
        get_current_user,
        lambda: user,
    )
    monkeypatch.setitem(
        app.dependency_overrides,
        get_db,
        lambda: db,
    )

    get_selector = Mock(
        side_effect=AssertionError(
            "Selector must not be initialized for exact confirmations"
        )
    )
    monkeypatch.setattr(agent, "get_selector", get_selector)

    run = Mock(
        return_value={
            "intent": expected_intent,
            "tool_results": [],
            "final_response": "Cancellation confirmation processed.",
        }
    )
    monkeypatch.setattr(agent, "run_agent", run)

    with TestClient(app) as client:
        response = client.post(
            "/api/agent/chat",
            json={"message": message},
        )

    assert response.status_code == 200
    assert run.call_count == 1
    assert run.call_args.args[0] == message
    assert run.call_args.args[3] is None
    get_selector.assert_not_called()

def test_policy_question_does_not_initialize_selector(monkeypatch):
    user = User(id=uuid4(), role=UserRole.USER)
    db = Mock(spec=Session)
    monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: user)
    monkeypatch.setitem(app.dependency_overrides, get_db, lambda: db)
    get_selector = Mock(
        side_effect=AssertionError("Selector must not be initialized for policy questions")
    )
    monkeypatch.setattr(agent, "get_selector", get_selector)
    run = Mock(
        return_value={
            "intent": "policy_search",
            "tool_results": [],
            "final_response": "Cited policy answer [S1].",
        }
    )
    monkeypatch.setattr(agent, "run_agent", run)

    with TestClient(app) as client:
        response = client.post(
            "/api/agent/chat",
            json={"message": "What is the registration policy?"},
        )

    assert response.status_code == 200
    assert run.call_args.args[3] is None
    get_selector.assert_not_called()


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


# ---------------------------------------------------------
# Phase 4: Event Operations Agent tests
# ---------------------------------------------------------

def test_cancellation_request_requires_confirmation():
    user = User(id=uuid4(), role=UserRole.ADMIN)
    selector = Mock()
    db = Mock(spec=Session)

    state = run_agent(
        "Cancel event",
        user,
        db,
        selector,
    )

    assert "CONFIRM CANCEL EVENT" in state["final_response"]
    assert state["tool_results"] == []
    selector.select.assert_not_called()


def test_cancel_event_requires_admin(monkeypatch):
    event_id = uuid4()
    cancel = Mock()

    schema = TOOLS["cancel_event"][0]

    monkeypatch.setitem(
        TOOLS,
        "cancel_event",
        (schema, cancel, "Cancel an event"),
    )

    user = User(id=uuid4(), role=UserRole.USER)
    selector = Mock()
    db = Mock(spec=Session)

    state = run_agent(
        f"CONFIRM CANCEL EVENT {event_id}",
        user,
        db,
        selector,
    )

    assert state["tool_results"] == []
    assert "Only an administrator" in state["final_response"]
    cancel.assert_not_called()
    selector.select.assert_not_called()


def test_confirmed_event_cancellation(monkeypatch):
    event_id = uuid4()
    cancel = Mock(
        return_value={
            "id": str(event_id),
            "title": "Python Workshop",
        }
    )

    schema = TOOLS["cancel_event"][0]

    monkeypatch.setitem(
        TOOLS,
        "cancel_event",
        (schema, cancel, "Cancel an event"),
    )

    user = User(id=uuid4(), role=UserRole.ADMIN)
    selector = Mock()
    db = Mock(spec=Session)

    state = run_agent(
        f"CONFIRM CANCEL EVENT {event_id}",
        user,
        db,
        selector,
    )

    cancel.assert_called_once()

    assert cancel.call_args.args[0] is db
    assert cancel.call_args.args[1] is user
    assert cancel.call_args.args[2].event_id == event_id

    assert len(state["tool_results"]) == 1
    assert "Python Workshop" in state["final_response"]
    selector.select.assert_not_called()


def test_confirmed_registration_cancellation_uses_authenticated_user(
    monkeypatch,
):
    event_id = uuid4()
    cancel = Mock(
        return_value={
            "event_id": str(event_id),
        }
    )

    schema = TOOLS["cancel_registration"][0]

    monkeypatch.setitem(
        TOOLS,
        "cancel_registration",
        (schema, cancel, "Cancel own registration"),
    )

    user = User(id=uuid4(), role=UserRole.USER)
    selector = Mock()
    db = Mock(spec=Session)

    state = run_agent(
        f"CONFIRM CANCEL REGISTRATION {event_id}",
        user,
        db,
        selector,
    )

    cancel.assert_called_once()

    assert cancel.call_args.args[0] is db
    assert cancel.call_args.args[1] is user
    assert cancel.call_args.args[2].event_id == event_id

    assert "registration" in state["final_response"].lower()
    selector.select.assert_not_called()


def test_cancellation_tools_are_hidden_from_llm():
    user = User(id=uuid4(), role=UserRole.ADMIN)
    selector = Mock()
    selector.select.return_value = None

    run_agent(
        "Find Python events",
        user,
        Mock(spec=Session),
        selector,
    )

    offered_tools = {
        item["name"]
        for item in selector.select.call_args.args[1]
    }

    assert "cancel_event" not in offered_tools
    assert "cancel_registration" not in offered_tools


def test_search_then_register_when_exactly_one_event_matches(
    monkeypatch,
    event,
):
    search_schema = TOOLS["search_events"][0]
    register_schema = TOOLS["register_participant"][0]

    search = Mock(
        return_value={
            "events": [event],
            "total": 1,
        }
    )

    register = Mock(
        return_value={
            "event_id": str(event["id"]),
        }
    )

    monkeypatch.setitem(
        TOOLS,
        "search_events",
        (search_schema, search, "Search events"),
    )

    monkeypatch.setitem(
        TOOLS,
        "register_participant",
        (register_schema, register, "Register participant"),
    )

    selector = Mock()
    selector.select.side_effect = [
        ToolCall(
            name="search_events",
            arguments={"q": "Python"},
        ),
        ToolCall(
            name="register_participant",
            arguments={"event_id": str(event["id"])},
        ),
    ]

    user = User(id=uuid4(), role=UserRole.USER)
    db = Mock(spec=Session)

    state = run_agent(
        "Find Python workshops and register me",
        user,
        db,
        selector,
    )

    assert selector.select.call_count == 2
    search.assert_called_once()
    register.assert_called_once()

    # Registration must use the authenticated user.
    assert register.call_args.args[0] is db
    assert register.call_args.args[1] is user
    assert register.call_args.args[2].event_id == event["id"]

    assert len(state["tool_calls"]) == 2
    assert len(state["tool_results"]) == 2
    assert "Registration successful" in state["final_response"]


def test_multiple_matching_events_require_user_selection(
    monkeypatch,
    event,
):
    second_event = {
        **event,
        "id": uuid4(),
        "title": "Advanced Python Workshop",
    }

    search_schema = TOOLS["search_events"][0]

    search = Mock(
        return_value={
            "events": [event, second_event],
            "total": 2,
        }
    )

    monkeypatch.setitem(
        TOOLS,
        "search_events",
        (search_schema, search, "Search events"),
    )

    selector = Mock()
    selector.select.return_value = ToolCall(
        name="search_events",
        arguments={"q": "Python"},
    )

    user = User(id=uuid4(), role=UserRole.USER)

    state = run_agent(
        "Find Python workshops and register me",
        user,
        Mock(spec=Session),
        selector,
    )

    assert selector.select.call_count == 1
    assert len(state["tool_calls"]) == 1
    assert len(state["tool_results"]) == 1

    assert "multiple matching events" in state["final_response"].lower()
    assert event["title"] in state["final_response"]
    assert second_event["title"] in state["final_response"]

# ---------------------------------------------------------
# Week 6: Combined Agent + RAG integration tests
# ---------------------------------------------------------

def test_agent_routes_policy_question_to_rag_and_returns_citations():
    citation = {
        "document_id": str(uuid4()),
        "source": "event_policy.pdf",
        "title": "Event Policy",
        "version": 1,
        "chunk_index": 0,
        "excerpt": "Participants must register before attending.",
    }

    rag_result = {
        "answer": "Participants must register before attending [S1].",
        "citations": [citation],
        "insufficient_evidence": False,
    }

    policy_executor = Mock(return_value=rag_result)
    policy_tool = (
        PolicyQuestion,
        policy_executor,
        "Answer questions using uploaded policy documents.",
    )

    selector = Mock()
    selector.select.return_value = ToolCall(
        name="ask_policy",
        arguments={
            "question": "What is the event registration policy?"
        },
    )

    db = Mock(spec=Session)
    user = User(id=uuid4(), role=UserRole.USER)

    state = run_agent(
        "What is the event registration policy?",
        user,
        db,
        selector,
        policy_tool=policy_tool,
    )

    # The agent must offer the RAG tool to the model.
    offered_tools = {
        item["name"]
        for item in selector.select.call_args.args[1]
    }
    assert "ask_policy" in offered_tools

    # The RAG executor must receive the authenticated context.
    policy_executor.assert_called_once()
    assert policy_executor.call_args.args[0] is db
    assert policy_executor.call_args.args[1] is user
    assert (
        policy_executor.call_args.args[2].question
        == "What is the event registration policy?"
    )

    # The answer and verified citations must reach the final state.
    assert state["intent"] == "ask_policy"
    assert "must register" in state["final_response"]
    assert "Event Policy" in state["final_response"]
    assert state["retrieved_documents"] == [citation]


def test_agent_event_request_uses_event_tool_not_rag(
    monkeypatch,
    event,
):
    event_search = Mock(
        return_value=([event], 1)
    )
    monkeypatch.setattr(event_service, "search", event_search)

    policy_executor = Mock(
        return_value={
            "answer": "Unexpected policy answer",
            "citations": [],
            "insufficient_evidence": True,
        }
    )

    policy_tool = (
        PolicyQuestion,
        policy_executor,
        "Answer questions using uploaded policy documents.",
    )

    selector = Mock()
    selector.select.return_value = ToolCall(
        name="search_events",
        arguments={"q": "Python"},
    )

    db = Mock(spec=Session)
    user = User(id=uuid4(), role=UserRole.USER)

    state = run_agent(
        "Find Python events",
        user,
        db,
        selector,
        policy_tool=policy_tool,
    )

    # Event search should execute.
    event_search.assert_called_once()

    # The policy retrieval tool should not execute.
    policy_executor.assert_not_called()

    assert state["intent"] == "search_events"
    assert event["title"] in state["final_response"]
