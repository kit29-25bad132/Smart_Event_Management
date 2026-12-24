"""Live-provider evaluation for the event assistant tool selector.

Unlike ``evaluate_ai.py`` (scripted deterministic model), this runner sends the
real tool-selection requests to the configured OpenAI-compatible chat model
endpoint, e.g. local Ollama. Tool service boundaries and policy corpus are
stubbed exactly as in the deterministic suite, so the score measures live model
routing/argument behaviour only and never replaces deterministic assertions.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.agent.model import ChatCompletionsSelector  # noqa: E402
from scripts.evaluate_ai import run_case  # noqa: E402


class CountingSelector:
    def __init__(self, inner):
        self.inner = inner
        self.calls: list[dict] = []

    def select(self, message: str, tools: list[dict]):
        action = self.inner.select(message, tools)
        self.calls.append({
            "message": message[:300],
            "tools": [tool["name"] for tool in tools],
            "selected": action.name if action else None,
        })
        return action


def evaluate(dataset_path: Path, selector) -> dict:
    dataset = json.loads(dataset_path.read_text(encoding="utf-8"))
    cases = dataset["cases"] if isinstance(dataset, dict) else dataset
    results = []
    for case in cases:
        result = run_case(case, selector_override=selector)
        result["selector_calls"] = list(selector.calls)
        results.append(result)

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
        "mode": "live_provider",
        "dataset": dataset_path.name,
        "evaluated_at": datetime.now(timezone.utc).isoformat(),
        "total": len(results),
        "passed": passed,
        "failed": len(results) - passed,
        "accuracy": round(passed / len(results), 4) if results else 0.0,
        "by_category": category_metrics,
        "results": results,
    }


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--dataset",
        type=Path,
        default=BACKEND_ROOT / "evaluations" / "live_dataset.json",
    )
    parser.add_argument("--output", type=Path, default=None)
    parser.add_argument("--fail-under", type=float, default=0.0)
    args = parser.parse_args()

    endpoint = os.getenv(
        "AGENT_MODEL_ENDPOINT",
        "http://127.0.0.1:11434/v1/chat/completions",
    )
    model = os.getenv("AGENT_MODEL", "qwen2.5:latest")
    api_key = os.getenv("AGENT_MODEL_API_KEY")
    timeout = float(os.getenv("AGENT_MODEL_TIMEOUT_SECONDS", "60"))
    max_retries = int(os.getenv("AGENT_MODEL_MAX_RETRIES", "1"))

    inner = ChatCompletionsSelector(
        endpoint=endpoint,
        model=model,
        api_key=api_key,
        timeout=timeout,
        max_retries=max_retries,
    )
    selector = CountingSelector(inner)
    summary = evaluate(args.dataset, selector)
    summary["provider"] = {"endpoint": endpoint, "model": model}

    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(json.dumps(summary, indent=2), encoding="utf-8")
        print(f"Wrote {args.output}")

    print(
        f"Live-provider evaluation ({model}): "
        f"{summary['passed']}/{summary['total']} passed "
        f"({summary['accuracy'] * 100:.1f}%)"
    )
    for category, counts in summary["by_category"].items():
        print(
            f"  {category}: {counts['passed']}/{counts['total']} "
            f"({counts['accuracy'] * 100:.1f}%)"
        )
    if summary["accuracy"] < args.fail_under:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
