from functools import lru_cache
from pydantic import Field, HttpUrl, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    app_name: str = "Agentic AI Smart Event Management System API"
    environment: str = "development"
    log_level: str = "INFO"
    backend_cors_origins: str = "http://localhost:3001"
    database_url: str = "postgresql+psycopg://smart_event:change-me@localhost:5435/smart_event_management"
    jwt_secret_key: str = ""
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 30
    agent_model_endpoint: HttpUrl | None = None
    agent_model: str | None = None
    agent_model_timeout_seconds: float = Field(default=60, ge=1, le=120)
    agent_model_api_key: SecretStr | None = None
    rag_openai_api_key: SecretStr | None = None
    rag_ollama_endpoint: HttpUrl = "http://localhost:11434/api/embeddings"
    rag_min_similarity: float = Field(default=0.65, ge=0, le=1)
    turnstile_enabled: bool = False
    turnstile_secret_key: SecretStr | None = None
    model_config = SettingsConfigDict(env_file=".env", extra="ignore", case_sensitive=False)

    @field_validator("agent_model_endpoint", "agent_model", "agent_model_api_key", "rag_openai_api_key", "turnstile_secret_key", mode="before")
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

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.backend_cors_origins.split(",") if origin.strip()]

@lru_cache
def get_settings() -> Settings:
    return Settings()

