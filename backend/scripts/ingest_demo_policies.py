"""Upload clearly labelled synthetic demonstration policies through the admin RAG API.

These fixtures are not approved organizational policy. The runner never embeds
a token in command-line arguments, prints no credentials, and only posts the
fixture files in scripts/fixtures/demo_policies.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from pathlib import Path

import httpx

BACKEND_ROOT = Path(__file__).resolve().parents[1]
FIXTURE_DIR = Path(__file__).resolve().parent / "fixtures" / "demo_policies"


def _load_token(path: str | None) -> str:
    if path:
        raw = Path(path).read_text(encoding="utf-8").strip()
        if raw.startswith("{"):
            value = json.loads(raw).get("token")
            if isinstance(value, str) and value.strip():
                return value.strip()
            raise SystemExit("Token file JSON does not contain a token")
        if raw:
            return raw
        raise SystemExit("Token file is empty")
    value = os.getenv("SMART_EVENT_ADMIN_TOKEN", "").strip()
    if value:
        return value
    raise SystemExit("Provide --token-file or SMART_EVENT_ADMIN_TOKEN")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base-url", default="http://127.0.0.1:8001", help="Backend base URL")
    parser.add_argument("--token-file", help="Path to a JSON token file or plain-token file")
    parser.add_argument("--fixture-dir", default=str(FIXTURE_DIR), help="Directory of demo policy .md files")
    parser.add_argument("--timeout", type=float, default=120.0)
    args = parser.parse_args(argv)

    token = _load_token(args.token_file)
    fixture_dir = Path(args.fixture_dir)
    files = sorted(fixture_dir.glob("*.md"))
    if not files:
        raise SystemExit(f"No Markdown fixtures found in {fixture_dir}")

    base = args.base_url.rstrip("/")
    headers = {"Authorization": f"Bearer {token}"}
    with httpx.Client(timeout=args.timeout) as client:
        # Idempotency: inspect current documents before generating paid/quota-limited embeddings.
        existing = client.get(f"{base}/api/rag/documents", headers=headers)
        if existing.status_code != 200:
            print(f"Unable to inspect existing corpus: HTTP {existing.status_code}")
            return 1
        documents = existing.json()
        for file_path in files:
            source = "demo-synthetic-" + file_path.stem.replace("_", "-")
            if any(item.get("source") == source and item.get("status") == "ACTIVE" for item in documents):
                print(f"preserved active source: {source}; upload a new version explicitly if content changed")
                continue
            title = "[DEMONSTRATION ONLY] " + file_path.stem.replace("_", " ")
            try:
                response = client.post(
                    f"{base}/api/rag/documents",
                    headers=headers,
                    data={"source": source, "title": title},
                    files={"file": (file_path.name, file_path.read_bytes(), "text/markdown")},
                )
            except httpx.HTTPError as exc:
                print(f"upload failed for {file_path.name}: {type(exc).__name__}")
                return 1
            if response.status_code != 201:
                detail = response.text.replace(token, "[redacted]")[:500]
                print(f"upload refused for {file_path.name}: HTTP {response.status_code} {detail}")
                return 1
            result = response.json()
            print(
                f"uploaded {file_path.name}: source={result.get('source')} "
                f"version={result.get('version')} chunks={result.get('chunk_count')} "
                f"title={result.get('title')}"
            )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
