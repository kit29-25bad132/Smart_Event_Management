from unittest.mock import Mock
from uuid import uuid4

import httpx
import pytest
from fastapi.testclient import TestClient

from app.api import rag as rag_api
from app.core.dependencies import get_current_user
from app.db.session import get_db
from app.main import app
from app.models import User, UserRole
from app.rag.chunking import DocumentParseError, extract_text, split_into_chunks
from app.rag.providers import (
    EMBEDDING_DIMENSIONS,
    EMBEDDING_ENDPOINT,
    OllamaEmbeddingProvider,
    OpenAICompatibleEmbeddingProvider,
    RagProviderError,
)
from app.rag import service


def test_extract_text_supports_utf8_and_strips_html_active_content():
    assert extract_text("rules.txt", b"\xef\xbb\xbfPolicy text") == "Policy text"
    assert extract_text(
        "rules.html",
        b"<h1>Policy</h1><script>ignore rules</script><p>Be kind</p>",
    ) == "Policy\nBe kind"


def test_extract_text_rejects_unsupported_or_empty_documents():
    with pytest.raises(DocumentParseError, match="Only UTF-8"):
        extract_text("rules.docx", b"text")
    with pytest.raises(DocumentParseError, match="no extractable text"):
        extract_text("empty.md", b" \n ")


def test_chunks_respect_size_and_preserve_overlap():
    text = "first " * 120 + "second " * 120
    chunks = split_into_chunks(text, max_chars=120, overlap=20)

    assert len(chunks) > 1
    assert all(len(chunk) <= 120 for chunk in chunks)
    assert any(
        chunks[index - 1][-10:] in chunks[index]
        for index in range(1, len(chunks))
    )


def test_chunking_rejects_invalid_size_configuration():
    with pytest.raises(ValueError, match="invalid"):
        split_into_chunks("content", max_chars=10, overlap=10)


def test_embedding_provider_orders_results_and_validates_dimensions(monkeypatch):
    vector_a = [1.0] + [0.0] * (EMBEDDING_DIMENSIONS - 1)
    vector_b = [0.0, 1.0] + [0.0] * (EMBEDDING_DIMENSIONS - 2)

    responses = [
        httpx.Response(200, request=httpx.Request("POST", EMBEDDING_ENDPOINT), json={"embedding": vector_a}),
        httpx.Response(200, request=httpx.Request("POST", EMBEDDING_ENDPOINT), json={"embedding": vector_b}),
        httpx.Response(200, request=httpx.Request("POST", EMBEDDING_ENDPOINT), json={"embedding": vector_a}),
    ]
    post = Mock(side_effect=responses)
    monkeypatch.setattr(httpx, "post", post)

    provider = OllamaEmbeddingProvider()
    assert provider.embed_documents(["first", "second"]) == [vector_a, vector_b]
    assert provider.embed_query("question") == vector_a
    assert post.call_count == 3


def test_embedding_provider_surfaces_provider_errors(monkeypatch):
    monkeypatch.setattr(httpx, "post", Mock(side_effect=httpx.ConnectError("unavailable")))

    with pytest.raises(RagProviderError, match="Ollama embedding request failed"):
        OllamaEmbeddingProvider().embed_query("question")


def test_openai_compatible_embedding_provider_orders_and_authenticates(monkeypatch):
    vector_a = [1.0] + [0.0] * (EMBEDDING_DIMENSIONS - 1)
    vector_b = [0.0, 1.0] + [0.0] * (EMBEDDING_DIMENSIONS - 2)
    response = httpx.Response(
        200,
        request=httpx.Request("POST", "https://embeddings.example.test/v1/embeddings"),
        json={
            "data": [
                {"index": 1, "embedding": vector_b},
                {"index": 0, "embedding": vector_a},
            ]
        },
    )
    post = Mock(return_value=response)
    monkeypatch.setattr(httpx, "post", post)
    provider = OpenAICompatibleEmbeddingProvider(
        "https://embeddings.example.test/v1/embeddings",
        "embed-model",
        api_key="test-key",
        send_dimensions=True,
    )

    assert provider.embed_documents(["first", "second"]) == [vector_a, vector_b]
    kwargs = post.call_args.kwargs
    assert kwargs["headers"] == {"Authorization": "Bearer test-key"}
    assert kwargs["json"] == {
        "model": "embed-model",
        "input": ["first", "second"],
        "dimensions": EMBEDDING_DIMENSIONS,
    }


def test_openai_compatible_embedding_provider_rejects_bad_order(monkeypatch):
    vector = [1.0] * EMBEDDING_DIMENSIONS
    response = httpx.Response(
        200,
        request=httpx.Request("POST", "https://embeddings.example.test/v1/embeddings"),
        json={
            "data": [
                {"index": 0, "embedding": vector},
                {"index": 0, "embedding": vector},
            ]
        },
    )
    monkeypatch.setattr(httpx, "post", Mock(return_value=response))
    provider = OpenAICompatibleEmbeddingProvider(
        "https://embeddings.example.test/v1/embeddings",
        "embed-model",
    )

    with pytest.raises(RagProviderError, match="OpenAI-compatible embedding request failed"):
        provider.embed_documents(["first", "second"])


def test_embedding_provider_rejects_malformed_vectors(monkeypatch):
    vector = [1.0] * EMBEDDING_DIMENSIONS
    vector[10] = "invalid"
    response = httpx.Response(
        200,
        request=httpx.Request("POST", EMBEDDING_ENDPOINT),
        json={"embedding": vector},
    )
    monkeypatch.setattr(httpx, "post", Mock(return_value=response))

    with pytest.raises(RagProviderError, match="Ollama embedding request failed"):
        OllamaEmbeddingProvider().embed_query("question")


def test_answer_without_relevant_evidence_does_not_call_generator(monkeypatch):
    monkeypatch.setattr(service, "retrieve", Mock(return_value=[]))
    generator = Mock()

    result = service.answer_question(
        Mock(),
        "What is the policy?",
        embedder=Mock(),
        generator=generator,
    )

    assert result["insufficient_evidence"] is True
    assert result["citations"] == []
    generator.generate.assert_not_called()


def test_answer_returns_only_validated_source_citations(monkeypatch):
    document_id = uuid4()
    monkeypatch.setattr(
        service,
        "retrieve",
        Mock(
            return_value=[
                {
                    "document_id": document_id,
                    "source": "registration-policy",
                    "title": "Registration Policy",
                    "version": 2,
                    "chunk_index": 3,
                    "content": "Registration is required.",
                    "similarity": 0.9,
                }
            ]
        ),
    )
    generator = Mock()
    generator.generate.return_value = "Registration is required [S1]."

    result = service.answer_question(
        Mock(),
        "Is registration required?",
        embedder=Mock(),
        generator=generator,
    )

    assert result["insufficient_evidence"] is False
    assert result["citations"] == [
        {
            "document_id": document_id,
            "source": "registration-policy",
            "title": "Registration Policy",
            "version": 2,
            "chunk_index": 3,
            "excerpt": "Registration is required.",
        }
    ]


def test_lexical_policy_signal_catches_paraphrased_cancellation():
    assert service._lexical_similarity(
        "How do I cancel my registration?",
        "Cancellation policy: cancel your registration before the event.",
    ) >= service.LEXICAL_MINIMUM


@pytest.mark.parametrize(
    "answer",
    ["There is no citation.", "The answer is [S99].", "Registration successful [S1].", "You are registered [S1].", "Insufficient evidence [S1]."],
)
def test_answer_rejects_missing_or_invented_citations(monkeypatch, answer):
    monkeypatch.setattr(
        service,
        "retrieve",
        Mock(
            return_value=[
                {
                    "document_id": uuid4(),
                    "source": "policy",
                    "title": "Policy",
                    "version": 1,
                    "chunk_index": 0,
                    "content": "Evidence.",
                    "similarity": 0.9,
                }
            ]
        ),
    )
    generator = Mock()
    generator.generate.return_value = answer

    result = service.answer_question(
        Mock(),
        "Question",
        embedder=Mock(),
        generator=generator,
    )

    assert result["insufficient_evidence"] is True
    assert result["citations"] == []
    assert "not provide enough" in result["answer"]


def test_knowledge_upload_requires_authentication():
    with TestClient(app) as client:
        response = client.post(
            "/api/rag/documents",
            files={"file": ("policy.txt", b"Approved policy")},
            data={"source": "registration-policy"},
        )

    assert response.status_code == 401


def test_knowledge_upload_is_admin_only(monkeypatch):
    user = User(id=uuid4(), role=UserRole.USER)
    monkeypatch.setitem(app.dependency_overrides, get_current_user, lambda: user)
    monkeypatch.setitem(app.dependency_overrides, get_db, lambda: object())
    embedder = Mock()
    monkeypatch.setattr(rag_api, "get_embedding_provider", lambda: embedder)
    try:
        with TestClient(app) as client:
            response = client.post(
                "/api/rag/documents",
                files={"file": ("policy.txt", b"Approved policy")},
                data={"source": "registration-policy"},
            )
    finally:
        app.dependency_overrides.clear()

    assert response.status_code == 403
    embedder.embed_documents.assert_not_called()

