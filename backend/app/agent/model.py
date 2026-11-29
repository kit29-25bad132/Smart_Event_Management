"""Configurable Chat Completions transport for an approved model endpoint."""

import json

import httpx

from app.agent.graph import ModelUnavailable, ToolCall


class ChatCompletionsSelector:
    def __init__(self, endpoint: str, model: str, api_key: str | None):
        self.endpoint = endpoint
        self.model = model
        self.api_key = api_key

    def select(self, message: str, tools: list[dict]) -> ToolCall | None:
        headers = {"Authorization": f"Bearer {self.api_key}"} if self.api_key else {}
        try:
            response = httpx.post(
                self.endpoint,
                headers=headers,
                timeout=15,
                json={
                    "model": self.model,
                    "messages": [
                        {"role": "system", "content": (
                            "Select one event tool only when the user's request supports its use. "
                            "Never invent UUIDs, dates, timezones or missing fields. "
                            "If required information is missing or the request is unsupported, "
                            "return no tool call."
                        )},
                        {"role": "user", "content": message},
                    ],
                    "tools": [{"type": "function", "function": tool} for tool in tools],
                    "tool_choice": "auto",
                },
            )
            response.raise_for_status()
            calls = response.json()["choices"][0]["message"].get("tool_calls") or []
            if not calls:
                return None
            if len(calls) != 1 or calls[0]["type"] != "function":
                raise ValueError("Expected one function call")
            function = calls[0]["function"]
            return ToolCall(name=function["name"], arguments=json.loads(function["arguments"]))
        except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError, AttributeError) as exc:
            raise ModelUnavailable from exc
