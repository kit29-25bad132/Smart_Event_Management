from functools import lru_cache
from typing import Literal

from pydantic import Field, HttpUrl, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "Agentic AI Smart Event Management System API"
    environment: str = "development"
    log_level: str = "INFO"
    backend_cors_origins: str = "http://localhost:3001,http://127.0.0.1:3001"
    database_url: str = "postgresql+psycopg://smart_event:change-me@localhost:5435/smart_event_management"
    database_connect_timeout_seconds: int = Field(default=5, ge=1, le=60)
    database_pool_size: int = Field(default=5, ge=1, le=50)
    database_max_overflow: int = Field(default=10, ge=0, le=100)
    database_use_pgbouncer: bool = False
    jwt_secret_key: str = ""
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 30
    enable_api_docs: bool = True
    rate_limit_enabled: bool = False
    rate_limit_window_seconds: int = Field(default=60, ge=1, le=3600)
    rate_limit_default_requests: int = Field(default=120, ge=1, le=100_000)
    rate_limit_auth_requests: int = Field(default=20, ge=1, le=10_000)
    rate_limit_ai_requests: int = Field(default=30, ge=1, le=10_000)
    trust_proxy_headers: bool = False
    security_headers_enabled: bool = True
    agent_model_endpoint: HttpUrl | None = None
    agent_model: str | None = None
    agent_model_timeout_seconds: float = Field(default=60, ge=1, le=120)
    agent_model_api_key: SecretStr | None = None
    agent_model_max_retries: int = Field(default=1, ge=0, le=5)
    rag_embedding_provider: Literal["ollama", "openai_compatible"] = "ollama"
    rag_embedding_endpoint: HttpUrl | None = None
    rag_embedding_model: str | None = None
    rag_embedding_api_key: SecretStr | None = None
    rag_embedding_send_dimensions: bool = True
    rag_embedding_timeout_seconds: float = Field(default=30, ge=1, le=120)
    rag_provider_max_retries: int = Field(default=1, ge=0, le=5)
    rag_answer_timeout_seconds: float = Field(default=30, ge=1, le=120)
    rag_openai_api_key: SecretStr | None = None
    rag_ollama_endpoint: HttpUrl = "http://localhost:11434/api/embeddings"
    rag_min_similarity: float = Field(default=0.65, ge=0, le=1)
    turnstile_enabled: bool = False
    turnstile_secret_key: SecretStr | None = None
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", case_sensitive=False)

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_database_url(cls, value):
        if isinstance(value, str):
            stripped = value.strip()
            if stripped.startswith("postgres://"):
                return "postgresql+psycopg://" + stripped[len("postgres://") :]
            if stripped.startswith("postgresql://"):
                return "postgresql+psycopg://" + stripped[len("postgresql://") :]
            return stripped
        return value

    @field_validator(
        "agent_model_endpoint",
        "agent_model",
        "agent_model_api_key",
        "rag_embedding_endpoint",
        "rag_embedding_model",
        "rag_embedding_api_key",
        "rag_openai_api_key",
        "turnstile_secret_key",
        mode="before",
    )
    @classmethod
    def empty_optional_values_are_none(cls, value):
        return None if value == "" else value

    @model_validator(mode="after")
    def validate_jwt_secret(self):
        known_placeholders = {"", "change-me", "replace-with-a-long-random-secret", "development-only-change-me"}
        if self.jwt_secret_key in known_placeholders or len(self.jwt_secret_key) < 32:
            raise ValueError("JWT_SECRET_KEY must be a non-placeholder value of at least 32 characters")
        return self

    @model_validator(mode="after")
    def validate_turnstile(self):
        secret = self.turnstile_secret_key.get_secret_value() if self.turnstile_secret_key else ""
        test_secret = "1x0000000000000000000000000000000AA"
        if self.environment.lower() == "production":
            if not self.turnstile_enabled or not secret:
                raise ValueError("TURNSTILE_ENABLED and TURNSTILE_SECRET_KEY are required in production")
            if secret == test_secret:
                raise ValueError("Cloudflare Turnstile test credentials are not allowed in production")
        if self.turnstile_enabled and not secret:
            raise ValueError("TURNSTILE_SECRET_KEY is required when TURNSTILE_ENABLED=true")
        return self

    @model_validator(mode="after")
    def validate_production_hardening(self):
        if self.environment.lower() == "production" and not self.rate_limit_enabled:
            raise ValueError("RATE_LIMIT_ENABLED must be true in production")
        return self

    @model_validator(mode="after")
    def validate_embedding_provider(self):
        if self.rag_embedding_provider == "openai_compatible":
            if not self.rag_embedding_endpoint or not self.rag_embedding_model:
                raise ValueError(
                    "RAG_EMBEDDING_ENDPOINT and RAG_EMBEDDING_MODEL are required "
                    "when RAG_EMBEDDING_PROVIDER=openai_compatible"
                )
        return self

    @model_validator(mode="after")
    def validate_provider_transport(self):
        if self.environment.lower() == "production":
            endpoints = (
                ("AGENT_MODEL_ENDPOINT", self.agent_model_endpoint),
                (
                    "RAG_EMBEDDING_ENDPOINT or RAG_OLLAMA_ENDPOINT",
                    self.rag_embedding_endpoint or self.rag_ollama_endpoint,
                ),
            )
            for setting_name, endpoint in endpoints:
                if endpoint and endpoint.scheme != "https":
                    raise ValueError(f"{setting_name} must use https in production")
        return self

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.backend_cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
