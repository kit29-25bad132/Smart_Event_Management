from app.core.config import get_settings
from app.rag.providers import (
    ChatCompletionsAnswerGenerator,
    OllamaEmbeddingProvider,
)


def get_embedding_provider() -> OllamaEmbeddingProvider:
    return OllamaEmbeddingProvider(str(get_settings().rag_ollama_endpoint))


def get_answer_generator() -> ChatCompletionsAnswerGenerator | None:
    settings = get_settings()

    if not settings.agent_model_endpoint or not settings.agent_model:
        return None

    key = settings.agent_model_api_key

    return ChatCompletionsAnswerGenerator(
        str(settings.agent_model_endpoint),
        settings.agent_model,
        key.get_secret_value() if key else None,
    )
