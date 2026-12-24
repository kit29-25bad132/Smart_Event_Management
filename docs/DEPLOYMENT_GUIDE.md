# Deployment guide

Date: 2026-12-24. This guide covers local validation and the prepared Docker/
CI path. Managed Supabase staging is migrated to `0006_observability` and
validated by the full browser E2E through a local API/frontend. Hosted backend/
frontend deployment is **not completed**; the owner actions at the end remain
required before production traffic.

## 1. Components and prerequisites

- Repository: `Smart_Event_Management_integration`
- Backend: Python 3.12, FastAPI, SQLAlchemy, Alembic, `uv` (`backend/`)
- Database: PostgreSQL 16 with `pgvector` extension
- Frontend: Next.js 16 / React 19 / Node 24 (`frontend/`)
- Local AI: Ollama with `qwen2.5:latest` (tool selection) and
  `nomic-embed-text:latest` (768-D embeddings), or OpenAI-compatible providers
- Optional browser tools: Chrome/Chromium for Playwright
- Containers: Docker Desktop / Docker Engine with Compose

Current migration chain (single head):

`0001_initial_schema -> 0002_knowledge_rag -> 0003_application_persistence ->
0004_avatar_text -> 0005_ollama_vectors -> 0006_observability`

`0006_observability` adds `agent_sessions`, `agent_runs`, `tool_calls`,
`audit_logs`, indexes, and capacity/time-range/rating check constraints.

## 2. Environment configuration

Never commit real secrets. Copy examples locally and replace placeholders.

Backend (`backend/.env` or host environment):

```dotenv
ENVIRONMENT=development
BACKEND_CORS_ORIGINS=http://localhost:3001,http://127.0.0.1:3001
DATABASE_URL=postgresql+psycopg://smart_event:change-me-local-only@127.0.0.1:5435/smart_event_management
JWT_SECRET_KEY=<at-least-32-char-random-secret>
JWT_ALGORITHM=HS256
JWT_ACCESS_TOKEN_EXPIRE_MINUTES=30
TURNSTILE_ENABLED=true
TURNSTILE_SECRET_KEY=<real-cloudflare-secret>
AGENT_MODEL_ENDPOINT=http://127.0.0.1:11434/v1/chat/completions
AGENT_MODEL=qwen2.5:latest
RAG_OLLAMA_ENDPOINT=http://127.0.0.1:11434/api/embeddings
RAG_EMBEDDING_PROVIDER=ollama
RAG_MIN_SIMILARITY=0.65
```

For local-only validation, `TURNSTILE_ENABLED=false` and a disposable JWT
secret may be used. Production config validation rejects placeholders and
requires explicit production hardening values.

Frontend (`frontend/.env.local` or build args):

```dotenv
NEXT_PUBLIC_API_URL=http://127.0.0.1:8001
NEXT_PUBLIC_TURNSTILE_SITE_KEY=<real-or-cloudflare-test-site-key>
```

## 3. Local startup

```powershell
# Repository root; starts only project databases, loops back to 127.0.0.1
docker compose up -d smart-event-postgres-dev smart-event-postgres-test

# Backend (from backend/)
uv sync --locked --extra dev
uv run python -m alembic upgrade head
uv run python -m uvicorn app.main:app --reload --port 8001

# Frontend (from frontend/)
npm ci
npm run dev -- --port 3001
```

`scripts/dev-up.ps1`, `scripts/dev-down.ps1`, and `scripts/health-check.ps1`
provide non-destructive PowerShell helpers for local checks. Do not run
`alembic upgrade head` blindly against a shared application database; review
and back up first.

Local URLs: API `http://127.0.0.1:8001`, API docs `/docs`, readiness
`/api/ready`, frontend `http://localhost:3001` or `http://127.0.0.1:3001`.
The backend CORS origin list must match the browser origin exactly.

## 4. Validation and smoke checks

Backend (disposable test DB on loopback 5434, separate from app DB):

```powershell
# From backend. Example disposable local values only.
$env:JWT_SECRET_KEY='local-validation-secret-0123456789abcdef'
$env:TURNSTILE_ENABLED='false'
$env:TEST_DATABASE_URL='postgresql+psycopg://smart_event_test:change-me-test-only@127.0.0.1:5434/local_validation_20261222'
uv run python -m pytest -q
```

Current measured backend result: **128 passed**. For a fresh isolated database:

```powershell
docker exec <project-postgres-test-container> createdb -U smart_event_test local_validation_20261222
$env:DATABASE_URL=$env:TEST_DATABASE_URL
uv run python -m alembic upgrade head
```

AI evaluation:

```powershell
uv run python scripts/evaluate_ai.py --output evaluations/results.json
# Deterministic: 66/66 passed.
# Live local provider (slow on CPU):
$env:AGENT_MODEL_ENDPOINT='http://127.0.0.1:11434/v1/chat/completions'
$env:AGENT_MODEL='qwen2.5:latest'
$env:AGENT_MODEL_MAX_RETRIES='0'
uv run python scripts/evaluate_live.py --output evaluations/live_results.json
```

Frontend and browser E2E:

```powershell
# frontend/
npm run lint
npm run typecheck
npm run build
$env:E2E_FRONTEND_URL='http://localhost:3001'
$env:E2E_BACKEND_URL='http://127.0.0.1:8001'
$env:E2E_ADMIN_EMAIL='<disposable-local-admin-email>'
$env:E2E_ADMIN_PASSWORD='<disposable-local-admin-password>'
npx playwright test
```

Create the disposable admin only in an isolated database via
`backend/scripts/create_admin.py` (or equivalent local bootstrap). Measured
browser result: **7 passed**.

## 5. Docker and CI

Build and smoke test locally:

```powershell
docker build -t smart-event-api:local backend
docker build -t smart-event-web:local --build-arg NEXT_PUBLIC_API_URL=http://127.0.0.1:8001 frontend
```

- Backend image: locked production sync, non-root `app` user, Uvicorn without
  server header, `/api/ready` healthcheck. Supply a reachable migrated database
  and non-placeholder JWT secret at runtime.
- Frontend image: multi-stage Next build, non-root `node` user, `/` healthcheck,
  copied `next.config.ts` for runtime security headers. Supply the production
  public API URL and Turnstile site key as build args.
- Latest images were rebuilt after the observability changes and smoke-tested:
  backend `/api/ready` returned HTTP 200 as non-root `app`; frontend `/` returned
  HTTP 200 as non-root `node`; security headers were present; smoke containers
  were removed.

GitHub Actions: `.github/workflows/validation.yml` runs frontend install/audit/
lint/typecheck/build, backend locked sync/`pip-audit`/migration/pytest against an
isolated `pgvector/pgvector:0.8.0-pg16` service, and Docker build/smoke jobs.
It is configured for pull requests, pushes to `integration/phase6`/`main`, and
manual dispatch. Remote runs `51322771451` and `51598840114` passed on
`integration/phase6`; run `51598840114` validated frontend, backend (including
`pip-audit`, migration, full pytest), and Docker build/smoke jobs. Backend
Docker supports platform-injected `PORT` for Render (`render.yaml` blueprint,
health path `/api/ready`).

Supabase staging: DSN/build migrations were run against session pooler port
`5432` only (not transaction port `6543`); Alembic reached
`0006_observability`, `pgvector 0.8.2` was installed, and the full 7-test
browser suite passed through local API + built frontend, after which disposable
rows were deleted and cleanup confirmed 0 rows. Keep credentials in the ignored
`.env`/deployment secret store, never commit them or print full URIs.

## 6. Hosted deployment owner checklist

1. **Managed PostgreSQL / Supabase**: staging project is migrated to
   `0006_observability` with pgvector enabled. Remaining owner steps: store the
   session-pooler connection string in the deployment secret manager, apply
   network/role restrictions, verify backup/restore, and re-check
   `alembic current` + `/api/ready` after the hosted API attaches. Never point
   Alembic at transaction pooler port `6543`.
2. **Hosted FastAPI**: deploy backend container (`render.yaml` blueprint ready)
   with production env: strong JWT secret, exact CORS origins, Turnstile enabled
   and real secret, database URL with pool/PgBouncer settings, provider
   endpoint/key, `ENVIRONMENT=production`. Confirm non-root runtime, platform
   `PORT`, and HTTPS healthcheck `/api/ready`.
3. **Hosted model/embeddings**: point `AGENT_MODEL_*` at an approved
   OpenAI-compatible tool-calling provider and configure embedding provider.
   Re-embed or ingest the approved policy corpus with the production model; run
   a live evaluation before exposing policy traffic.
4. **Frontend hosting (e.g. Vercel)**: set `NEXT_PUBLIC_API_URL` to the hosted
   HTTPS API origin and real Turnstile site key, deploy, and verify CSP/security
   headers, login, CORS, and AI chat.
5. **GitHub Actions / branch protection**: remote CI passes for
   `integration/phase6` (draft PR #8); require review and checks before merging
   to `main`.
6. **Operations**: configure TLS, backups/restore tests, centralized logs/metrics/
   alerts, shared rate limiting for multiple replicas, and secrets rotation.
7. **Release gate**: confirm the local `orjson` shim backed by `meteorjson` is
   installed and `pip-audit` is clean; track the `meteorjson` maintenance cutoff
   (2027-05-31) and migrate before then; complete staging security/load/UAT checks.

## 7. Rollback and data safety

- Back up before migrations. The schema chain is forward-only through
  `0006_observability`; do not edit applied revisions.
- For knowledge vectors, `scripts/reembed_knowledge.py` fills new 768-D vectors
  atomically and preserves legacy 1536-D vectors; do not fabricate vectors.
- Keep old app/container images for rollback; database downgrade requires an
  explicit reviewed plan because new observability tables/constraints and new
  knowledge rows may not exist in older code.
- Never run destructive volume deletion on shared/production databases without
  explicit owner approval.
