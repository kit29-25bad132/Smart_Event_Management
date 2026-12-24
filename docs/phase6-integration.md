# Phase 6 integration and setup

## Runtime flow

JWT authentication supplies the current user. The LangGraph selector receives
only allowed tools and validated JSON schemas. Business adapters call existing
services; models never receive database connections. Non-admins cannot execute
admin tools. Registrations use the authenticated user, require an explicit
request, and use either a user-supplied UUID or the single verified search result.
An explicit `register me for event <UUID>` with exactly one UUID uses a
deterministic adapter, avoiding model transcription errors. Cancellation tools remain hidden from the model and require exact confirmation.

Policy requests can select `ask_policy`; keyword-based fallback is available
when model selection fails. Explicit policy-plus-search/registration requests
resolve policy first, then run the bounded business graph. Missing evidence or
provider errors stop the business action. Conditional requests (`if`, `unless`,
`provided`, `eligible`) require a separate explicit request after policy review.
This conservative English routing does not interpret every natural-language
condition. It is not a general autonomous planner.

RAG searches active documents with non-null Ollama vectors, takes up to five
matches, and applies `RAG_MIN_SIMILARITY` (default 0.65). Evidence is untrusted
text. The answer model must emit valid supplied citation labels; the backend no
longer manufactures a citation. It also rejects common transaction-success
claims in policy answers; this conservative phrase check is not a semantic proof. Valid labels establish source identity, not
semantic proof of every claim. Malicious-document groundedness still needs a
larger reviewed evaluation corpus. Retrieved text never enters business-tool
selection in the hybrid flow.

## Configuration

Keep real secrets in local environment files, never version control.

```powershell
# Run Ollama locally; installation/model download is required once.
ollama serve
ollama pull nomic-embed-text
```

`RAG_OLLAMA_ENDPOINT=http://localhost:11434/api/embeddings` uses the fixed
`nomic-embed-text` model and requires exactly 768 finite, nonzero numeric values.
Document/query vectors use the same provider and model. Changing the model even
to another 768-dimensional model requires a new embedding space and re-embedding.
Do not substitute models silently. The legacy RAG_OPENAI_API_KEY setting is no
longer used by the runtime provider.

Set `AGENT_MODEL_ENDPOINT`, `AGENT_MODEL`, and optional `AGENT_MODEL_API_KEY` for
a compatible chat-completions tool-calling endpoint. For local Ollama validation:
`AGENT_MODEL_ENDPOINT=http://localhost:11434/v1/chat/completions` and
`AGENT_MODEL=qwen2.5:latest`. These were temporary test settings, not changes to
tracked or local environment files. Selector timeout is configurable with `AGENT_MODEL_TIMEOUT_SECONDS` (default
60 seconds, range 1-120); embeddings
and answers use 30-second per-call timeouts. Multi-call requests can take longer.
Timeouts produce truthful failures; cold models can exceed these limits.

Use a non-placeholder JWT secret of at least 32 characters. Match the browser
origin exactly in `BACKEND_CORS_ORIGINS`. The example includes both loopback
origins. The frontend is server-backed only and reads
`NEXT_PUBLIC_API_URL=http://127.0.0.1:8001` (the former mock-data switch was
removed). Production requires real Cloudflare Turnstile credentials; validation
used TURNSTILE_ENABLED=false in an isolated container, and browser fixture
tokens. A separate real siteverify call with Cloudflare public test credentials
passed; production-domain/challenge verification remains untested.

```powershell
# Repository root
 docker compose up -d smart-event-postgres-dev smart-event-postgres-test
# backend
 uv sync --locked --extra dev
 uv run python -m alembic heads
 uv run python -m uvicorn app.main:app --reload --port 8001
# frontend
 npm ci
 npm run dev -- --port 3001
```

Apply migrations only after reviewing the target and validating against isolated
databases. Do not run upgrade blindly against the current application database.

## Migration and retained knowledge

The single revision chain is:
`0001_initial_schema -> 0002_knowledge_rag -> 0003_application_persistence ->
0004_avatar_text -> 0005_ollama_vectors -> 0006_observability`.

`0006_observability` adds persisted agent sessions/runs, tool-call traces,
audit logs, indexes, and venue/event/feedback check constraints. Observability
payloads redact secret-like fields and document `excerpt`/`content` values.
Admin listing endpoints are `GET /api/agent/runs` and `GET /api/audit-logs`.

The incoming, unapplied file `0003_ollama_768.py` now declares revision
`0005_ollama_vectors` after `0004_avatar_text`. It adds nullable
`embedding_ollama vector(768)` and makes the existing `embedding vector(1536)`
nullable. No previously applied migration was edited. It does not cast, truncate,
drop, or overwrite old vectors. No approximate vector index existed; exact
cosine search remains in use. Indexing and scale evaluation are future work.

Before rollout, back up the database and inventory active documents and vectors.
Validate the provider with the actual configured model. After the reviewed
forward migration, fill the new column for explicit document IDs:

```powershell
uv run python -m scripts.reembed_knowledge <document-uuid> [more-document-uuids]
```

The script locks and commits each document atomically. Failed documents roll
back; retry fills only missing new vectors. It preserves content, document
versions, active flags and legacy vectors. Run in a maintenance window because
embedding calls hold document/chunk locks. Verify active-document coverage and
retrieval before enabling policy traffic. Legacy-only chunks are excluded from
new-model search until re-embedded. Re-uploading approved original documents is
also supported, but creates a new version and supersedes the old version.
Do not fabricate vectors by padding or truncation. Automatic downgrade is
intentionally refused because new records may lack legacy embeddings.

Fresh/upgrade validation helper (requires a NEW empty local `phase6_*` database
on port 5434 and explicit DATABASE_URL):

```powershell
uv run python scripts/validate_phase6_migration.py
# In a different NEW empty database:
$env:PHASE6_UPGRADE='1'
uv run python scripts/validate_phase6_migration.py
```

## Tests and boundaries

```powershell
# backend; set a valid test JWT and safe TEST_DATABASE_URL
uv run python -m pytest -q
# frontend
npm run lint
npm run typecheck
npm run build
npm audit --audit-level=high
$env:E2E_FRONTEND_URL='http://localhost:3001'
# Supply credentials for a dedicated admin in an isolated database.
npx playwright test
# Separate non-deterministic live provider evaluation; requires the synthetic
# Phase 6 test policy fixture to have been ingested in that isolated database.
npx playwright test --config playwright.live.config.ts
```

`npm run lint` uses the committed ESLint 10 flat configuration. The live test is
separated by configuration from deterministic browser regressions; its failures
are reported separately, not suppressed. Backend tests use mocked model
providers unless explicitly described as live in the report.

The assistant model context is stateless between requests. A client-supplied
`session_id` only groups persisted observability runs; it is not model memory or
a conversation transcript. UI history remains account-scoped local display
history. Old shared `chats` history is deliberately not imported into a user's
private history. History remains local browser data; this is not an encryption
boundary against someone with access to browser storage.

Remaining owner actions: approved policy corpus and groundedness evaluation,
production secrets/Turnstile, hosted deployment, monitoring, backup and rollout
rehearsal, and temporary `meteorjson` fork migration before 2027-05-31.
`orjson` advisories have been remediated via the audited compatibility shim;
remote CI and admin-fixture browser coverage now pass. Supabase integration
remains outside this task.
