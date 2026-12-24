
import re
import time
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy.orm import Session

from app.agent.graph import ACTION_RE, POLICY_RE, run_agent
from app.agent.rag_tools import POLICY_TOOL
from app.agent.model import ChatCompletionsSelector
from app.core.config import get_settings
from app.core.dependencies import get_current_user, require_admin
from app.db.session import get_db
from app.models import User
from app.schemas.observability import AgentRunListOut, AgentRunOut, AgentToolCallOut
from app.services.observability_service import (
    list_agent_runs,
    record_agent_run,
    sanitize_error,
)

router = APIRouter(prefix="/api/agent", tags=["agent"])
compat_router = APIRouter(prefix="/api", tags=["agent"])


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
    session_id: Annotated[
        str,
        StringConstraints(strip_whitespace=True, min_length=1, max_length=128),
    ] | None = None


class AgentResponse(BaseModel):
    intent: str | None
    tool_results: list[dict]
    final_response: str
    run_id: UUID | None = None
    session_id: str | None = None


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


def _request_id(request: Request) -> str | None:
    return (
        getattr(request.state, "request_id", None)
        or request.headers.get("X-Request-ID")
        or None
    )


def _provider_metadata(selector, message: str) -> tuple[str, str | None]:
    settings = get_settings()
    uses_policy = bool(POLICY_RE.search(message)) and (
        selector is None or not ACTION_RE.search(message)
    )
    if selector is None:
        if uses_policy:
            return settings.rag_embedding_provider, (
                settings.agent_model or settings.rag_embedding_model
            )
        return "deterministic", None
    endpoint = str(settings.agent_model_endpoint or "").lower()
    provider = "ollama" if "11434" in endpoint or "ollama" in endpoint else "openai_compatible"
    if uses_policy:
        provider = f"{provider}+{settings.rag_embedding_provider}"
    return provider, settings.agent_model


@router.post("/chat", response_model=AgentResponse)
@compat_router.post("/chat", response_model=AgentResponse)
def chat(
    data: AgentRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if data.allow_create:
        require_admin(user)

    # Deterministic operations must keep working when no model is configured.
    selector = None if is_deterministic_request(data.message) else get_selector()
    provider, model = _provider_metadata(selector, data.message)
    started = time.perf_counter()

    try:
        state = run_agent(
            data.message,
            user,
            db,
            selector,
            allow_create=data.allow_create,
            policy_tool=POLICY_TOOL,
        )
    except Exception as exc:
        latency_ms = int((time.perf_counter() - started) * 1000)
        try:
            db.rollback()
        except Exception:
            pass
        record_agent_run(
            db,
            user=user,
            message=data.message,
            state=None,
            status="FAILED",
            error_message=sanitize_error(exc),
            latency_ms=latency_ms,
            request_id=_request_id(request),
            session_key=data.session_id,
            provider=provider,
            model=model,
        )
        raise

    latency_ms = int((time.perf_counter() - started) * 1000)
    run, session_key = record_agent_run(
        db,
        user=user,
        message=data.message,
        state=state,
        status="COMPLETED",
        latency_ms=latency_ms,
        request_id=_request_id(request),
        session_key=data.session_id,
        provider=provider,
        model=model,
    )

    return AgentResponse(
        intent=state["intent"],
        tool_results=state["tool_results"],
        final_response=state["final_response"],
        run_id=run.id if run is not None else None,
        session_id=session_key,
    )


@router.get("/runs", response_model=AgentRunListOut)
def runs(
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    rows, total = list_agent_runs(db, limit=limit, offset=offset)
    items = [
        AgentRunOut(
            id=row.id,
            session_id=(
                row.session.session_key
                if row.session is not None and row.session.session_key
                else str(row.session_id)
            ),
            user_id=row.user_id,
            request_id=row.request_id,
            user_message=row.user_message,
            intent=row.intent,
            status=row.status,
            final_response=row.final_response,
            error_message=row.error_message,
            provider=row.provider,
            model=row.model,
            latency_ms=row.latency_ms,
            prompt_tokens=row.prompt_tokens,
            completion_tokens=row.completion_tokens,
            created_at=row.created_at,
            tool_calls=[
                AgentToolCallOut.model_validate(tool) for tool in row.tool_calls
            ],
        )
        for row in rows
    ]
    return AgentRunListOut(items=items, total=total)
