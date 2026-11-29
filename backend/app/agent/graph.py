"""Route one natural-language request to at most one event tool."""

import logging
from typing import Protocol, TypedDict
from uuid import UUID

from fastapi import HTTPException
from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel, ValidationError
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.agent.tools import TOOLS
from app.models import User, UserRole

logger = logging.getLogger(__name__)


class ToolCall(BaseModel):
    name: str
    arguments: dict


class AgentState(TypedDict):
    user_id: UUID
    message: str
    intent: str | None
    tool_calls: list[ToolCall]
    tool_results: list[dict]
    retrieved_documents: list[dict]
    final_response: str


class ModelUnavailable(Exception):
    pass


class ToolSelector(Protocol):
    def select(self, message: str, tools: list[dict]) -> ToolCall | None: ...


def run_agent(message: str, user: User, db: Session, selector: ToolSelector,
              *, allow_create: bool = False) -> AgentState:
    available = {
        name: tool for name, tool in TOOLS.items()
        if name != "create_event" or (allow_create and user.role == UserRole.ADMIN)
    }

    def select_tool(state: AgentState) -> dict:
        schemas = [
            {"name": name, "description": description, "parameters": schema.model_json_schema()}
            for name, (schema, _, description) in available.items()
        ]
        try:
            call = selector.select(state["message"], schemas)
        except ModelUnavailable:
            logger.warning("Event agent model request failed")
            return {"final_response": "The event assistant is temporarily unavailable."}
        if call is None:
            return {"final_response": "Ask to search events, provide an event ID for details, "
                                      "or provide the required details for an authorised create request."}
        if call.name not in available:
            return {"final_response": "That event operation is unavailable for this request."}
        return {"intent": call.name, "tool_calls": [call]}

    def execute_tool(state: AgentState) -> dict:
        call = state["tool_calls"][0]
        schema, execute, _ = available[call.name]
        try:
            arguments = schema.model_validate(call.arguments)
        except ValidationError as exc:
            fields = ", ".join(str(error["loc"][0]) for error in exc.errors() if error["loc"])
            return {"final_response": f"Please provide valid event details ({fields or 'check event times'})."}
        try:
            result = execute(db, user, arguments)
        except HTTPException as exc:
            db.rollback()
            return {"final_response": str(exc.detail)}
        except SQLAlchemyError:
            db.rollback()
            logger.warning("Event tool failed: %s", call.name)
            return {"final_response": "The event service could not verify the outcome. "
                                      "Check the event list before retrying a create request."}
        return {"tool_results": [result]}

    def respond(state: AgentState) -> dict:
        if not state["tool_results"]:
            return {}
        result = state["tool_results"][0]
        if state["intent"] == "search_events":
            if not result["events"]:
                return {"final_response": "No events found on this page."}
            titles = ", ".join(event["title"] for event in result["events"])
            return {"final_response": f"Events on this page ({result['total']} total): {titles}"}
        prefix = "Created event" if state["intent"] == "create_event" else "Event"
        return {"final_response": f"{prefix}: {result['title']} ({result['id']})."}

    graph = StateGraph(AgentState)
    graph.add_node("select_tool", select_tool)
    graph.add_node("execute_tool", execute_tool)
    graph.add_node("respond", respond)
    graph.add_edge(START, "select_tool")
    graph.add_conditional_edges(
        "select_tool", lambda state: "execute" if state["tool_calls"] else "finish",
        {"execute": "execute_tool", "finish": END},
    )
    graph.add_edge("execute_tool", "respond")
    graph.add_edge("respond", END)
    return graph.compile().invoke({
        "user_id": user.id, "message": message, "intent": None,
        "tool_calls": [], "tool_results": [], "retrieved_documents": [], "final_response": "",
    })
