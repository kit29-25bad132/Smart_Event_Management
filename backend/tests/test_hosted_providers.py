import json
from unittest.mock import Mock

import httpx
import pytest

from app.agent.model import ChatCompletionsSelector
from app.agent.tool_schema import clean_tool_parameters
from app.agent.tools import TOOLS
from app.core import provider_http
from app.rag.providers import EMBEDDING_DIMENSIONS, OpenAICompatibleEmbeddingProvider, RagProviderError


@pytest.mark.parametrize("name", ["search_events", "create_event", "update_event"])
def test_tool_parameters_are_reduced_to_common_function_schema_subset(name):
    cleaned = clean_tool_parameters(TOOLS[name][0].model_json_schema())
    serialized = json.dumps(cleaned)

    assert cleaned["type"] == "object"
    for unsupported in (
        '"$defs"',
        '"$ref"',
        '"anyOf"',
        '"oneOf"',
        '"allOf"',
        '"additionalProperties"',
        '"default"',
        '"exclusiveMinimum"',
    ):
        assert unsupported not in serialized

    if name == "create_event":
        assert cleaned["properties"]["capacity"]["minimum"] == 1
        assert cleaned["properties"]["status"]["enum"] == [
            "DRAFT",
            "PUBLISHED",
            "CANCELLED",
            "COMPLETED",
        ]
    if name == "search_events":
        assert cleaned["properties"]["q"]["type"] == "string"
        assert cleaned["properties"]["q"]["maxLength"] == 200
        assert "q" not in cleaned.get("required", [])


def test_model_selector_sends_cleaned_tool_schema_and_accepts_object_arguments(monkeypatch):
    response = httpx.Response(
        200,
        request=httpx.Request("POST", "https://example.test/chat"),
        json={
            "choices": [
                {
                    "message": {
                        "tool_calls": [
                            {
                                "type": "function",
                                "function": {
                                    "name": "search_events",
                                    "arguments": {"q": "Python"},
                                },
                            }
                        ]
                    }
                }
            ]
        },
    )
    post = Mock(return_value=response)
    monkeypatch.setattr(provider_http.httpx, "post", post)
    selector = ChatCompletionsSelector("https://example.test/chat", "gemini-2.5-flash", "test-key")

    call = selector.select(
        "Find Python events",
        [
            {
                "name": "search_events",
                "description": "Search events",
                "parameters": TOOLS["search_events"][0].model_json_schema(),
            }
        ],
    )

    assert call is not None
    assert call.name == "search_events"
    assert call.arguments == {"q": "Python"}
    function = post.call_args.kwargs["json"]["tools"][0]["function"]
    assert function["name"] == "search_events"
    assert function["parameters"]["properties"]["status"]["enum"] == [
        "DRAFT",
        "PUBLISHED",
        "CANCELLED",
        "COMPLETED",
    ]
    assert post.call_args.kwargs["headers"] == {"Authorization": "Bearer test-key"}


def test_model_selector_accepts_empty_arguments_for_optional_tools(monkeypatch):
    response = httpx.Response(
        200,
        request=httpx.Request("POST", "https://example.test/chat"),
        json={
            "choices": [
                {
                    "message": {
                        "tool_calls": [
                            {
                                "type": "function",
                                "function": {"name": "search_events", "arguments": ""},
                            }
                        ]
                    }
                }
            ]
        },
    )
    monkeypatch.setattr(provider_http.httpx, "post", Mock(return_value=response))
    selector = ChatCompletionsSelector("https://example.test/chat", "gemini-2.5-flash", None)

    call = selector.select("Find events", [{"name": "search_events", "parameters": {"type": "object"}}])

    assert call is not None
    assert call.arguments == {}


def test_embedding_provider_retries_429_and_honors_retry_after(monkeypatch):
    request = httpx.Request("POST", "https://example.test/embeddings")
    vector = [1.0] + [0.0] * (EMBEDDING_DIMENSIONS - 1)
    responses = [
        httpx.Response(429, headers={"Retry-After": "2"}, request=request),
        httpx.Response(
            200,
            request=request,
            json={"data": [{"index": 0, "embedding": vector}]},
        ),
    ]
    post = Mock(side_effect=responses)
    sleep = Mock()
    monkeypatch.setattr(provider_http.httpx, "post", post)
    monkeypatch.setattr(provider_http.time, "sleep", sleep)
    provider = OpenAICompatibleEmbeddingProvider(
        "https://example.test/embeddings",
        "gemini-embedding-001",
        max_retries=1,
    )

    assert provider.embed_query("policy") == vector
    assert post.call_count == 2
    sleep.assert_called_once_with(2.0)


def test_embedding_provider_accepts_gemini_missing_first_index(monkeypatch):
    request = httpx.Request("POST", "https://example.test/embeddings")
    first = [1.0] + [0.0] * (EMBEDDING_DIMENSIONS - 1)
    second = [0.0, 1.0] + [0.0] * (EMBEDDING_DIMENSIONS - 2)
    response = httpx.Response(
        200,
        request=request,
        json={
            "data": [
                {"embedding": first, "object": "embedding"},
                {"index": 1, "embedding": second, "object": "embedding"},
            ]
        },
    )
    monkeypatch.setattr(provider_http.httpx, "post", Mock(return_value=response))
    provider = OpenAICompatibleEmbeddingProvider(
        "https://example.test/embeddings",
        "gemini-embedding-001",
    )

    assert provider.embed_documents(["policy one", "policy two"]) == [first, second]


def test_embedding_provider_caps_retry_after_and_does_not_retry_client_errors(monkeypatch):
    request = httpx.Request("POST", "https://example.test/embeddings")
    post = Mock(return_value=httpx.Response(400, request=request))
    sleep = Mock()
    monkeypatch.setattr(provider_http.httpx, "post", post)
    monkeypatch.setattr(provider_http.time, "sleep", sleep)
    provider = OpenAICompatibleEmbeddingProvider(
        "https://example.test/embeddings",
        "embedding-model",
        max_retries=2,
    )

    with pytest.raises(RagProviderError, match="embedding request failed"):
        provider.embed_query("policy")
    assert post.call_count == 1
    sleep.assert_not_called()

    response_429 = httpx.Response(
        429,
        headers={"Retry-After": "60"},
        request=request,
    )
    assert provider_http._retry_delay(response_429, 0) == provider_http.MAX_RETRY_DELAY_SECONDS
