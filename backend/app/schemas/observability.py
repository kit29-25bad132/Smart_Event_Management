from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict


class AgentToolCallOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    tool_name: str
    arguments: dict | None = None
    result: dict | None = None
    status: str
    error_message: str | None = None
    latency_ms: int
    created_at: datetime


class AgentRunOut(BaseModel):
    id: UUID
    session_id: str
    user_id: UUID
    request_id: str | None = None
    user_message: str
    intent: str | None = None
    status: str
    final_response: str | None = None
    error_message: str | None = None
    provider: str | None = None
    model: str | None = None
    latency_ms: int
    prompt_tokens: int | None = None
    completion_tokens: int | None = None
    created_at: datetime
    tool_calls: list[AgentToolCallOut] = []


class AgentRunListOut(BaseModel):
    items: list[AgentRunOut]
    total: int


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    user_id: UUID | None = None
    action: str
    resource_type: str
    resource_id: str | None = None
    outcome: str
    request_id: str | None = None
    details: dict | None = None
    created_at: datetime


class AuditLogListOut(BaseModel):
    items: list[AuditLogOut]
    total: int
