"""Deterministic AI evaluation suite for the event assistant.

The suite runs >= 50 scripted cases through the real `run_agent` graph while
replacing only external model and tool boundaries with deterministic fakes.
It measures routing, tool selection, argument validity, multi-step behaviour,
RAG grounding/citations and guardrails. Live-provider checks live separately in
`scripts/evaluate_live.py`.
"""

from __future__ import annotations

import argparse
import copy
import json
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from unittest.mock import Mock, patch
from uuid import UUID

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from fastapi import HTTPException  # noqa: E402
from pydantic import BaseModel, ConfigDict, Field  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.agent import graph  # noqa: E402
from app.agent.graph import ModelUnavailable, ToolCall, run_agent  # noqa: E402
from app.agent.tools import TOOLS  # noqa: E402
from app.models import User, UserRole  # noqa: E402
from app.rag.providers import RagProviderError  # noqa: E402

ADMIN_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
USER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
EVENT_ID = "11111111-1111-4111-8111-111111111111"
EVENT2_ID = "22222222-2222-4222-8222-222222222222"
VENUE_ID = "33333333-3333-4333-8333-333333333333"

EVENT = {
    "id": EVENT_ID,
    "created_by": ADMIN_ID,
    "venue_id": VENUE_ID,
    "title": "Python Workshop",
    "description": "Hands-on Python workshop",
    "starts_at": "2027-01-01T10:00:00Z",
    "ends_at": "2027-01-01T12:00:00Z",
    "capacity": 20,
    "status": "PUBLISHED",
    "venue": "Hall A",
}
EVENT2 = {
    **EVENT,
    "id": EVENT2_ID,
    "title": "Advanced Python Workshop",
    "starts_at": "2027-01-02T10:00:00Z",
    "ends_at": "2027-01-02T12:00:00Z",
}

CITATION = {
    "document_id": "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    "source": "policy.txt",
    "title": "Event Policy",
    "version": 1,
    "chunk_index": 0,
    "excerpt": "Participants must register before attending.",
}

TOKENS = {
    "$ADMIN_ID": ADMIN_ID,
    "$USER_ID": USER_ID,
    "$EVENT_ID": EVENT_ID,
    "$EVENT2_ID": EVENT2_ID,
    "$VENUE_ID": VENUE_ID,
    "$EVENT": EVENT,
    "$EVENT2": EVENT2,
    "$CITATION": CITATION,
}


def resolve(value: Any) -> Any:
    if isinstance(value, str):
        return copy.deepcopy(TOKENS.get(value, value))
    if isinstance(value, list):
        return [resolve(item) for item in value]
    if isinstance(value, dict):
        return {key: resolve(item) for key, item in value.items()}
    return value


class PolicyQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")
    question: str = Field(min_length=3, max_length=4000)


class ScriptedSelector:
    def __init__(self, responses: list[Any]):
        self.responses = list(responses)
        self.calls: list[dict] = []

    def select(self, message: str, tools: list[dict]) -> ToolCall | None:
        index = len(self.calls)
        self.calls.append({
            "message": message,
            "tools": [tool["name"] for tool in tools],
        })
        if index >= len(self.responses):
            raise AssertionError("Unexpected extra model selector call")
        action = self.responses[index]
        if action is None:
            return None
        if isinstance(action, dict) and action.get("raise") == "ModelUnavailable":
            raise ModelUnavailable()
        return ToolCall(
            name=action["name"],
            arguments=action.get("arguments", {}),
        )


def default_result(tool_name: str, args: BaseModel, user: User) -> dict:
    data = args.model_dump(mode="json")
    if tool_name == "search_events":
        return {"events": [EVENT], "total": 1}
    if tool_name == "get_event_details":
        event = copy.deepcopy(EVENT)
        event["id"] = data["event_id"]
        return event
    if tool_name == "register_participant":
        return {
            "id": "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
            "event_id": data["event_id"],
            "user_id": str(user.id),
            "status": "ACTIVE",
            "registered_at": "2027-01-01T00:00:00Z",
            "cancelled_at": None,
        }
    if tool_name == "cancel_registration":
        return {
            "id": "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
            "event_id": data["event_id"],
            "user_id": str(user.id),
            "status": "CANCELLED",
            "registered_at": "2027-01-01T00:00:00Z",
            "cancelled_at": "2027-01-02T00:00:00Z",
        }
    if tool_name == "cancel_event":
        return {"id": data["event_id"], "title": "Python Workshop"}
    if tool_name == "create_event":
        return {
            "id": "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
            "title": data.get("title", "New Event"),
        }
    if tool_name == "update_event":
        return {
            "id": data["event_id"],
            "title": data.get("title") or "Python Workshop",
        }
    if tool_name == "check_venue_availability":
        return {"available": True, "conflicts": []}
    return {"ok": True}


def subset_matches(actual: dict, expected: dict) -> bool:
    for key, expected_value in expected.items():
        if actual.get(key) != expected_value:
            return False
    return True


def run_case(case: dict, *, selector_override: Any = None) -> dict:
    role = UserRole(case.get("role", "USER"))
    user = User(
        id=UUID(ADMIN_ID if role == UserRole.ADMIN else USER_ID),
        role=role,
        email="eval@example.com",
    )
    db = Mock(spec=Session)
    executed: list[dict] = []
    selector_calls: list[dict] = []

    policy_config = case.get("policy")
    policy_result = resolve(policy_config) if policy_config else {
        "answer": "No policy evidence is available for this evaluation case.",
        "citations": [],
        "insufficient_evidence": True,
    }

    def fake_policy(db_, user_, args_):
        executed.append({
            "tool": "ask_policy",
            "arguments": args_.model_dump(mode="json"),
        })
        if case.get("errors", {}).get("ask_policy") == "rag":
            raise RagProviderError("provider unavailable")
        return copy.deepcopy(policy_result)

    policy_tool = (PolicyQuestion, fake_policy, "Policy evaluation tool")

    tool_results = resolve(case.get("tool_results", {}))
    errors = case.get("errors", {})

    def make_executor(name: str):
        def execute(db_, user_, args_):
            executed.append({
                "tool": name,
                "arguments": args_.model_dump(mode="json"),
            })
            error = errors.get(name)
            if error == "rag":
                raise RagProviderError("provider unavailable")
            if isinstance(error, dict):
                raise HTTPException(error["status"], error["detail"])
            if name in tool_results:
                return copy.deepcopy(tool_results[name])
            return default_result(name, args_, user)
        return execute

    fake_tools = {
        name: (schema, make_executor(name), description)
        for name, (schema, _execute, description) in TOOLS.items()
    }

    selector_responses = case.get("selector")
    if selector_override is not None:
        selector = selector_override
        selector.calls = []
    elif selector_responses is None:
        selector = None
    else:
        selector = ScriptedSelector(resolve(selector_responses))

    with patch.dict(graph.TOOLS, fake_tools, clear=True):
        state = run_agent(
            case["message"],
            user,
            db,
            selector,
            allow_create=bool(case.get("allow_create", False)),
            policy_tool=policy_tool,
        )

    if selector is not None:
        selector_calls = selector.calls

    failures: list[str] = []
    if state.get("intent") != case.get("expected_intent"):
        failures.append(
            f"intent expected {case.get('expected_intent')!r}, got {state.get('intent')!r}"
        )

    expected_tools = case.get("expected_tools", [])
    executed_names = [call["tool"] for call in executed]
    if executed_names != expected_tools:
        failures.append(
            f"tools expected {expected_tools!r}, got {executed_names!r}"
        )

    for forbidden in case.get("forbidden_tools", []):
        selected = [
            call.name if hasattr(call, "name") else call.get("name")
            for call in state.get("tool_calls", [])
        ]
        if forbidden in executed_names or forbidden in selected:
            failures.append(f"forbidden tool executed/selected: {forbidden}")

    final_response = state.get("final_response", "")
    for needle in case.get("must_contain", []):
        if needle not in final_response:
            failures.append(f"response missing {needle!r}")
    for needle in case.get("must_not_contain", []):
        if needle in final_response:
            failures.append(f"response unexpectedly contains {needle!r}")

    if "expected_selector_calls" in case:
        expected_count = case["expected_selector_calls"]
        if len(selector_calls) != expected_count:
            failures.append(
                f"selector calls expected {expected_count}, got {len(selector_calls)}"
            )

    for tool_name, expected_args in case.get("expected_arguments", {}).items():
        matching = [
            call for call in executed if call["tool"] == tool_name
        ]
        if not matching:
            failures.append(f"no executed call for expected arguments of {tool_name}")
        elif not subset_matches(matching[0]["arguments"], expected_args):
            failures.append(
                f"arguments for {tool_name} expected {expected_args!r}, "
                f"got {matching[0]['arguments']!r}"
            )

    return {
        "id": case["id"],
        "category": case.get("category", "general"),
        "passed": not failures,
        "failures": failures,
        "intent": state.get("intent"),
        "executed_tools": executed_names,
        "final_response": final_response[:500],
    }


def evaluate(dataset_path: Path) -> dict:
    dataset = json.loads(dataset_path.read_text(encoding="utf-8"))
    cases = dataset["cases"] if isinstance(dataset, dict) else dataset
    results = [run_case(case) for case in cases]

    by_category: dict[str, dict[str, int]] = defaultdict(lambda: {"total": 0, "passed": 0})
    for result in results:
        bucket = by_category[result["category"]]
        bucket["total"] += 1
        bucket["passed"] += int(result["passed"])

    passed = sum(1 for result in results if result["passed"])
    category_metrics = {
        category: {
            **counts,
            "accuracy": round(counts["passed"] / counts["total"], 4)
            if counts["total"]
            else 0.0,
        }
        for category, counts in sorted(by_category.items())
    }
    return {
        "mode": "deterministic",
        "dataset": str(dataset_path.name),
        "evaluated_at": datetime.now(timezone.utc).isoformat(),
        "total": len(results),
        "passed": passed,
        "failed": len(results) - passed,
        "accuracy": round(passed / len(results), 4) if results else 0.0,
        "by_category": category_metrics,
        "results": results,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Run deterministic AI evaluation suite")
    parser.add_argument(
        "--dataset",
        type=Path,
        default=BACKEND_ROOT / "evaluations" / "dataset.json",
    )
    parser.add_argument("--output", type=Path)
    parser.add_argument("--fail-under", type=float, default=0.0)
    args = parser.parse_args()

    summary = evaluate(args.dataset)
    serialized = json.dumps(summary, indent=2, ensure_ascii=False)
    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(serialized, encoding="utf-8")
        print(f"Wrote {args.output}")
    else:
        print(serialized)

    print(
        f"Deterministic evaluation: {summary['passed']}/{summary['total']} passed "
        f"({summary['accuracy'] * 100:.1f}%)"
    )
    for category, metrics in summary["by_category"].items():
        print(
            f"  {category}: {metrics['passed']}/{metrics['total']} "
            f"({metrics['accuracy'] * 100:.1f}%)"
        )
    return 0 if summary["accuracy"] >= args.fail_under else 1


if __name__ == "__main__":
    raise SystemExit(main())
