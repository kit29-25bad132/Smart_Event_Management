import json
import logging
import re
from typing import Any
from uuid import uuid4

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.models import AgentRun, AgentSession, AuditLog, ToolCallRecord, User

logger = logging.getLogger(__name__)

MAX_MESSAGE_CHARS = 4000
MAX_RESPONSE_CHARS = 8000
MAX_STRING_CHARS = 500
MAX_JSON_CHARS = 8000
MAX_COLLECTION_ITEMS = 50
MAX_TRACE_ITEMS = 20

SENSITIVE_KEYS = {
    "password",
    "password_hash",
    "token",
    "access_token",
    "refresh_token",
    "secret",
    "api_key",
    "apikey",
    "authorization",
    "cookie",
    "set_cookie",
}
REDACTED_CONTENT_KEYS = {"excerpt", "content"}
URL_CREDENTIALS_RE = re.compile(r"([a-z][a-z0-9+.-]*://)[^/@\s]+@", re.IGNORECASE)


def request_id_from(request: Any) -> str | None:
    if request is None:
        return None
    state = getattr(request, "state", None)
    value = getattr(state, "request_id", None) if state is not None else None
    if value:
        return str(value)
    headers = getattr(request, "headers", None)
    if headers is not None:
        try:
            return headers.get("X-Request-ID") or None
        except Exception:
            return None
    return None


def _truncate(value: str, limit: int) -> str:
    if len(value) <= limit:
        return value
    return value[:limit] + "...[truncated]"


def sanitize_value(value: Any, *, depth: int = 0) -> Any:
    """Remove secrets and bound payload size before storing observability data."""

    if depth > 6:
        return "[max-depth]"
    if value is None or isinstance(value, (bool, int, float)):
        return value
    if isinstance(value, str):
        return _truncate(value, MAX_STRING_CHARS)
    if isinstance(value, dict):
        cleaned: dict[str, Any] = {}
        for index, (key, item) in enumerate(value.items()):
            if index >= MAX_COLLECTION_ITEMS:
                cleaned["[truncated]"] = True
                break
            key_text = str(key)
            lowered = key_text.lower().replace("-", "_")
            if lowered in SENSITIVE_KEYS or any(
                marker in lowered
                for marker in ("password", "secret", "token", "api_key", "authorization")
            ):
                cleaned[key_text] = "[redacted]"
            elif lowered in REDACTED_CONTENT_KEYS:
                cleaned[key_text] = "[redacted]"
            else:
                cleaned[key_text] = sanitize_value(item, depth=depth + 1)
        return cleaned
    if isinstance(value, (list, tuple, set)):
        items = [sanitize_value(item, depth=depth + 1) for item in list(value)[:MAX_COLLECTION_ITEMS]]
        if len(value) > MAX_COLLECTION_ITEMS:
            items.append("[truncated]")
        return items
    return _truncate(str(value), MAX_STRING_CHARS)


def sanitize_payload(value: Any) -> Any:
    cleaned = sanitize_value(value)
    try:
        serialized = json.dumps(cleaned, default=str)
    except (TypeError, ValueError):
        return {"truncated": True}
    if len(serialized) > MAX_JSON_CHARS:
        return {
            "truncated": True,
            "preview": serialized[:2000],
        }
    return cleaned


def sanitize_error(exc: BaseException) -> str:
    message = f"{type(exc).__name__}: {exc}"
    message = URL_CREDENTIALS_RE.sub(r"\1***@", message)
    return _truncate(message, 500)


def record_agent_run(
    db: Session,
    *,
    user: User,
    message: str,
    state: dict | None,
    status: str = "COMPLETED",
    error_message: str | None = None,
    latency_ms: int = 0,
    request_id: str | None = None,
    session_key: str | None = None,
    provider: str | None = None,
    model: str | None = None,
    prompt_tokens: int | None = None,
    completion_tokens: int | None = None,
) -> tuple[AgentRun | None, str | None]:
    """Persist one agent run and its sanitized tool traces."""

    normalized_key = (session_key or "").strip() or str(uuid4())
    normalized_key = normalized_key[:128]

    try:
        session = db.scalar(
            select(AgentSession).where(
                AgentSession.user_id == user.id,
                AgentSession.session_key == normalized_key,
            )
        )
        if session is None:
            session = AgentSession(
                user_id=user.id,
                session_key=normalized_key,
            )
            db.add(session)
            db.flush()

        safe_state = state or {}
        run = AgentRun(
            session_id=session.id,
            user_id=user.id,
            request_id=_truncate(request_id, 128) if request_id else None,
            user_message=_truncate(message, MAX_MESSAGE_CHARS),
            intent=(safe_state.get("intent") or None) if isinstance(safe_state.get("intent"), str) else None,
            status=status,
            final_response=(
                _truncate(str(safe_state["final_response"]), MAX_RESPONSE_CHARS)
                if safe_state.get("final_response")
                else None
            ),
            error_message=_truncate(error_message, 500) if error_message else None,
            provider=_truncate(provider, 100) if provider else None,
            model=_truncate(model, 200) if model else None,
            latency_ms=max(0, int(latency_ms)),
            prompt_tokens=prompt_tokens,
            completion_tokens=completion_tokens,
        )
        db.add(run)
        db.flush()

        traces = safe_state.get("tool_traces") or []
        if isinstance(traces, list):
            for trace in traces[:MAX_TRACE_ITEMS]:
                if not isinstance(trace, dict):
                    continue
                tool_name = str(trace.get("tool_name") or "unknown")[:64]
                db.add(
                    ToolCallRecord(
                        run_id=run.id,
                        tool_name=tool_name,
                        arguments=sanitize_payload(trace.get("arguments")),
                        result=sanitize_payload(trace.get("result")),
                        status=str(trace.get("status") or "COMPLETED")[:16],
                        error_message=(
                            _truncate(str(trace["error_message"]), 500)
                            if trace.get("error_message")
                            else None
                        ),
                        latency_ms=max(0, int(trace.get("latency_ms") or 0)),
                    )
                )

        db.commit()
        return run, normalized_key

    except Exception:
        logger.exception("Failed to persist agent observability record")
        try:
            db.rollback()
        except Exception:
            logger.exception("Failed to roll back observability transaction")
        return None, normalized_key


def record_audit(
    db: Session,
    *,
    user: User | None,
    action: str,
    resource_type: str,
    resource_id: Any = None,
    outcome: str = "SUCCESS",
    request_id: str | None = None,
    details: dict | None = None,
) -> AuditLog | None:
    """Persist an audit log entry. Observability failures never break requests."""

    try:
        entry = AuditLog(
            user_id=user.id if user is not None else None,
            action=action[:64],
            resource_type=resource_type[:64],
            resource_id=str(resource_id)[:128] if resource_id is not None else None,
            outcome=outcome[:16],
            request_id=_truncate(request_id, 128) if request_id else None,
            details=sanitize_payload(details) if details else None,
        )
        db.add(entry)
        db.commit()
        return entry
    except Exception:
        logger.exception("Failed to persist audit log")
        try:
            db.rollback()
        except Exception:
            logger.exception("Failed to roll back audit log transaction")
        return None


def list_agent_runs(
    db: Session,
    *,
    limit: int = 20,
    offset: int = 0,
) -> tuple[list[AgentRun], int]:
    total = db.scalar(select(func.count()).select_from(AgentRun)) or 0
    rows = list(
        db.scalars(
            select(AgentRun)
            .options(joinedload(AgentRun.tool_calls))
            .order_by(AgentRun.created_at.desc())
            .offset(offset)
            .limit(limit)
        ).unique()
    )
    return rows, total


def list_audit_logs(
    db: Session,
    *,
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[AuditLog], int]:
    total = db.scalar(select(func.count()).select_from(AuditLog)) or 0
    rows = list(
        db.scalars(
            select(AuditLog)
            .order_by(AuditLog.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
    )
    return rows, total
