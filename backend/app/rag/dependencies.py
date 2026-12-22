from app.core.config import get_settings
from app.rag.providers import (
    EMBEDDING_MODEL,
    ChatCompletionsAnswerGenerator,
    OllamaEmbeddingProvider,
    OpenAICompatibleEmbeddingProvider,
)


def get_embedding_provider() -> OllamaEmbeddingProvider | OpenAICompatibleEmbeddingProvider:
    settings = get_settings()
    if settings.rag_embedding_provider == "openai_compatible":
        key = settings.rag_embedding_api_key or settings.rag_openai_api_key
        return OpenAICompatibleEmbeddingProvider(
            endpoint=str(settings.rag_embedding_endpoint),
            model=str(settings.rag_embedding_model),
            api_key=key.get_secret_value() if key else None,
            timeout=settings.rag_embedding_timeout_seconds,
            max_retries=settings.rag_provider_max_retries,
            send_dimensions=settings.rag_embedding_send_dimensions,
        )
    return OllamaEmbeddingProvider(
        endpoint=str(settings.rag_embedding_endpoint or settings.rag_ollama_endpoint),
        model=settings.rag_embedding_model or EMBEDDING_MODEL,
        timeout=settings.rag_embedding_timeout_seconds,
        max_retries=settings.rag_provider_max_retries,
    )


def get_answer_generator() -> ChatCompletionsAnswerGenerator | None:
    settings = get_settings()

    if not settings.agent_model_endpoint or not settings.agent_model:
        return None

    key = settings.agent_model_api_key

    return ChatCompletionsAnswerGenerator(
        str(settings.agent_model_endpoint),
        settings.agent_model,
        key.get_secret_value() if key else None,
        timeout=settings.rag_answer_timeout_seconds,
        max_retries=settings.rag_provider_max_retries,
    )
