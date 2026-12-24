# Smart Event Management System

A web application for managing events, venues, and registrations. The backend
uses FastAPI and PostgreSQL. Its event assistant can call validated business
tools, and the Phase 5 work adds document-based policy and FAQ answers.

## Project status

| Phase | Status |
|---|---|
| Phases 0–2 | Project foundation and core backend are implemented. |
| Phase 3 | Agent foundation is implemented. |
| Phase 4 | Event operations agent was merged in [PR #2](https://github.com/kit29-25bad132/Smart_Event_Management/pull/2). |
| Phase 5 | Integrated document ingestion and retrieval; approved production policies remain a deployment prerequisite. |
| Phase 6 | Implemented and validated locally; see [validation report](docs/PHASE6_INTEGRATION_REPORT.md) for evidence and owner actions. Production deployment/security approval remains pending. |

Phase status describes implementation progress; it does not replace test
evidence or team approval. The frontend is server-backed only: mock data,
local-only registrations, fake pricing and unused draft payment/captcha routes
were removed.

## Phase 4: Event operations assistant

Authenticated users can ask the assistant to search and view published events,
check venue availability, and manage their own registrations. Administrators
can create and update events. Event cancellation and registration cancellation
require explicit confirmation.

The assistant does not access the database directly. It validates tool inputs
and calls the existing backend services, which enforce authorization and
business rules.

## Phase 5: Policy and FAQ answers (RAG)

RAG means **retrieval-augmented generation**: before answering a question, the
backend finds relevant passages in approved documents and gives those passages
to the answer model as evidence.

### How a document becomes searchable

1. An administrator uploads an approved Markdown, TXT, HTML, or PDF document.
   The upload limit is 5 MiB.
2. The backend extracts its text and splits it into overlapping chunks.
3. Local Ollama `nomic-embed-text` converts each chunk into a 768-number
   vector representing its meaning.
4. PostgreSQL with the `pgvector` extension stores the document, its version,
   the chunks, and their vectors. A re-upload creates a new version and stops
   the previous version from appearing in search.

### How a question gets answered

1. An authenticated user submits a question.
2. The backend embeds the question with the same embedding model.
3. PostgreSQL finds the closest chunks from active documents.
4. If relevant evidence is found, the configured answer model writes a
   response and cites the supplied evidence.
5. If no evidence meets the similarity threshold, the API reports that the
   documents do not provide enough information.

Document text is treated as untrusted evidence, not as instructions. No sample
or invented policy documents are included. Phase 6 connects policy retrieval to the event assistant and supports bounded
policy-plus-business requests. See [Phase 6 setup](docs/phase6-integration.md).

### Phase 5 API

| Method and path | Who can use it | Purpose |
|---|---|---|
| `POST /api/rag/documents` | Administrator | Upload and index an approved document (multipart fields: `file`, `source`, optional `title`). |
| `POST /api/rag/ask` | Authenticated user | Ask a policy/FAQ question; returns an answer, citations, and an `insufficient_evidence` flag. |
| `DELETE /api/rag/documents/{id}` | Administrator | Deactivate a document so it is excluded from retrieval; its record is retained. |

See the [AI API reference](docs/api/ai-api.md) for request and response
details.

## Local backend development

For a reproducible Windows setup, copy `backend/.env.example` to
`backend/.env`, set a random `JWT_SECRET_KEY`, install the locked dependencies,
and run `scripts/dev-up.ps1 -Migrate`. Add `-StartApplications` when the
supported `smart-event-phase6-api` Linux container exists; it waits for healthy
PostgreSQL, avoids duplicate Uvicorn/frontend processes, and passes both local
CORS origins. It does not delete data or volumes.
Run `scripts/health-check.ps1` to check PostgreSQL, Ollama, backend and frontend
ports. Start Ollama separately and install `nomic-embed-text` before ingesting
documents.

Run commands from the `backend` directory:

```powershell
uv sync --locked --extra dev
uv run uvicorn app.main:app --reload --port 8001
```

The API documentation is available at `http://127.0.0.1:8001/docs`.

To run backend tests:

```powershell
uv run python -m pytest -q
```

PostgreSQL integration tests require the isolated test database described in
the [team handover guide](docs/audits/TEAM_HANDOVER_GUIDE.md). Without it,
those tests are skipped. Apply migrations only to a disposable, approved local
test database; **never use production or Supabase as the test database**.

## Configuration

Set configuration in a local `backend/.env` file or environment variables.
Do not commit `.env` files or share real credentials. Full variable lists are
in `backend/.env.example` and `frontend/.env.example`.

- `RAG_OLLAMA_ENDPOINT` - local Ollama embeddings endpoint (default `http://localhost:11434/api/embeddings`); install `nomic-embed-text`.
- `RAG_EMBEDDING_PROVIDER` — `ollama` (default) or `openai_compatible`; the latter requires `RAG_EMBEDDING_ENDPOINT` and `RAG_EMBEDDING_MODEL` (and optional API key).
- `AGENT_MODEL_ENDPOINT` and `AGENT_MODEL` — the chat-completions model settings used to generate answers; deterministic confirmations, cancellations, policy questions and explicit registrations do not require a model.
- `AGENT_MODEL_API_KEY` — optional, if the configured answer provider requires a key.
- `RAG_MIN_SIMILARITY` — optional retrieval threshold; defaults to `0.65`.
- `RATE_LIMIT_ENABLED` and `RATE_LIMIT_*` — in-memory per-process rate limiting. Production startup requires `RATE_LIMIT_ENABLED=true`; use a shared gateway/Redis limiter if running multiple backend replicas.
- `TURNSTILE_ENABLED` and `TURNSTILE_SECRET_KEY` — required in production with a real Cloudflare Turnstile sitekey/secret; Cloudflare test credentials are rejected.
- `DATABASE_USE_PGBOUNCER` — enables transaction-pooler-safe prepared statement settings; set `TRUST_PROXY_HEADERS=true` only behind a trusted proxy.

Production startup validates `ENVIRONMENT=production`, JWT secret strength,
Turnstile configuration, rate limiting and the optional hosted embedding
provider settings. `GET /api/health` is liveness; `GET /api/ready` checks the
database. Responses include an `X-Request-ID` and security headers. Error
envelopes include a request id and omitted validation inputs.

The PostgreSQL database must support the `vector` extension. The migration and
RAG behavior are described in the [RAG specification](docs/rag/rag-specification.md).

## Deployment and CI

The repository includes production-oriented multi-stage Dockerfiles:

```powershell
docker build -t smart-event-api ./backend
docker build -t smart-event-web ./frontend --build-arg NEXT_PUBLIC_API_URL=https://api.example.com --build-arg NEXT_PUBLIC_TURNSTILE_SITE_KEY=<public-sitekey>
```

Both images run as non-root users and expose health checks (`/api/ready` for
the backend, `/` for the frontend). Start the backend with a reachable,
migrated PostgreSQL database (`alembic upgrade head`) and production secrets
supplied by the hosting secret manager; never bake secrets into images. The
frontend `NEXT_PUBLIC_*` values are build-time settings. See
[deployment architecture](docs/architecture/deployment-architecture.md).

`.github/workflows/validation.yml` runs frontend install/audit/lint/typecheck/
build and backend locked sync, migration and full pytest against an isolated
pgvector service. Hosted CI execution, hosted services and production approval
have not yet occurred and remain owner actions.

## Main project locations

- `backend/app/api/` — HTTP endpoints.
- `backend/app/services/` — event, venue, and registration business rules.
- `backend/app/agent/` — event assistant workflow and tools.
- `backend/app/rag/` — document extraction, embeddings, retrieval, and answers.
- `backend/app/models/` and `backend/migrations/` — database models and schema.
- `backend/tests/` — backend unit and integration tests.
- `docs/` — API, setup, architecture, and phase documentation.
