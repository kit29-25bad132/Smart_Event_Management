
import re
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy.orm import Session

from app.agent.graph import ACTION_RE, POLICY_RE, run_agent
from app.agent.rag_tools import POLICY_TOOL
from app.agent.model import ChatCompletionsSelector
from app.core.config import get_settings
from app.core.dependencies import get_current_user, require_admin
from app.db.session import get_db
from app.models import User

router = APIRouter(prefix="/api/agent", tags=["agent"])


class AgentRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    message: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True,
            min_length=1,
            max_length=4000,
        ),
    ]

    allow_create: bool = Field(default=False, strict=True)


class AgentResponse(BaseModel):
    intent: str | None
    tool_results: list[dict]
    final_response: str


def get_selector() -> ChatCompletionsSelector:
    settings = get_settings()

    if not settings.agent_model_endpoint or not settings.agent_model:
        raise HTTPException(
            status_code=503,
            detail="Event assistant model is not configured",
        )

    key = settings.agent_model_api_key

    return ChatCompletionsSelector(
        str(settings.agent_model_endpoint),
        settings.agent_model,
        key.get_secret_value() if key else None,
        timeout=settings.agent_model_timeout_seconds,
        max_retries=settings.agent_model_max_retries,
    )


def is_confirmation_only(message: str) -> bool:
    return bool(
        re.fullmatch(
            r"\s*CONFIRM CANCEL (?:EVENT|REGISTRATION) "
            r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-"
            r"[0-9a-f]{4}-[0-9a-f]{12}\s*",
            message,
            re.IGNORECASE,
        )
    )


def is_cancellation_request(message: str) -> bool:
    """Identify cancellation requests handled directly by the agent graph."""
    has_cancel = re.search(r"\bcancel\b", message, re.IGNORECASE)
    has_target = re.search(
        r"\b(event|registration)\b",
        message,
        re.IGNORECASE,
    )
    return bool(has_cancel and has_target and not POLICY_RE.search(message))


def is_policy_question(message: str) -> bool:
    return bool(POLICY_RE.search(message) and not ACTION_RE.search(message))


def is_explicit_registration(message: str) -> bool:
    return bool(
        re.fullmatch(
            r"\s*(?:register me|sign me up|enroll me|enrol me)\s+(?:for|in)\s+"
            r"(?:event\s+)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-"
            r"[0-9a-f]{4}-[0-9a-f]{12}\s*",
            message,
            re.IGNORECASE,
        )
    )


def is_deterministic_request(message: str) -> bool:
    return (
        is_confirmation_only(message)
        or is_cancellation_request(message)
        or is_policy_question(message)
        or is_explicit_registration(message)
    )


@router.post("/chat", response_model=AgentResponse)
def chat(
    data: AgentRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if data.allow_create:
        require_admin(user)

    # Deterministic operations must keep working when no model is configured.
    selector = None if is_deterministic_request(data.message) else get_selector()

    state = run_agent(
        data.message,
        user,
        db,
        selector,
        allow_create=data.allow_create,
        policy_tool=POLICY_TOOL,
    )

    return AgentResponse(
        intent=state["intent"],
        tool_results=state["tool_results"],
        final_response=state["final_response"],
    )
