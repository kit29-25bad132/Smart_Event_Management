# Deployment guide

Date: 2026-12-24. This guide covers local validation, the prepared Docker/CI
path, and the exact hosted staging sequence. Managed Supabase staging is
migrated to `0006_observability` and validated by the full browser E2E through
a local API/frontend. The backend container now includes hosted-provider
hardening and a Gemini OpenAI-compatible staging configuration. Hosted backend/
frontend deployment is **not completed**; the owner actions in section 6 remain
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
secret may be used. Production config validation rejects placeholders, requires
explicit production hardening values, and requires HTTPS for the configured
model endpoint and effective embedding endpoint (including the Ollama fallback).

Hosted staging AI configuration (one Google AI Studio key can be placed in both
secret variables; use separate restricted keys if issued separately):

```dotenv
ENVIRONMENT=production
AGENT_MODEL_ENDPOINT=https://generativelanguage.googleapis.com/v1beta/openai/chat/completions
AGENT_MODEL=gemini-2.5-flash
AGENT_MODEL_API_KEY=<secret>
AGENT_MODEL_MAX_RETRIES=1
RAG_EMBEDDING_PROVIDER=openai_compatible
RAG_EMBEDDING_ENDPOINT=https://generativelanguage.googleapis.com/v1beta/openai/embeddings
RAG_EMBEDDING_MODEL=gemini-embedding-001
RAG_EMBEDDING_API_KEY=<secret>
RAG_EMBEDDING_SEND_DIMENSIONS=true
RAG_PROVIDER_MAX_RETRIES=1
```

`gemini-embedding-001` accepts the OpenAI `dimensions: 768` parameter and the
backend still enforces and stores only 768-dimensional vectors. Gemini's free
tier has low rate limits and may use submitted data to improve its products;
use staging/synthetic or approved non-sensitive documents unless privacy and
security owners approve otherwise.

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

Current measured backend unit result: **111 passed, 27 skipped** (`TEST_DATABASE_URL` unset); prior full isolated PostgreSQL run: **128 passed**. For a fresh isolated database:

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

To exercise the hosted frontend/API with a real Turnstile widget instead of the
local test-token fixture:

```powershell
# frontend/, headed Chrome; complete the Turnstile challenge if prompted
$env:E2E_REAL_TURNSTILE='1'
$env:E2E_FRONTEND_URL='https://<vercel-branch-alias>.vercel.app'
$env:E2E_BACKEND_URL='https://<render-service>.onrender.com'
$env:E2E_ADMIN_EMAIL='<dedicated-staging-admin-email>'
$env:E2E_ADMIN_PASSWORD='<staging-admin-password-from-secret-store>'
npx playwright test --headed
```

Real mode removes the test-token fixture and drives real login/registration
forms so Cloudflare issues single-use tokens for the configured frontend
hostname. Do not run fixture mode against a backend with a real Turnstile
secret; it will reject the dummy test token. The suite writes disposable
venues/events/users to the target staging database, so run it only against
staging and clean those rows through an approved process afterwards.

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

Hosted-provider hardening:

- Model/embedding calls retry transient transport failures and HTTP
  `429/500/502/503/504`; `Retry-After` seconds are honored up to a 5-second
  cap, and non-retryable `4xx` responses fail immediately.
- Pydantic tool schemas are reduced to a conservative function-declaration
  subset (local `$ref` expansion, nullable-union flattening, unsupported
  keywords removed) before sending to the provider. This addresses Gemini
  compatibility for `$defs`/`$ref`/`anyOf`; all tool arguments are still
  validated server-side by the original Pydantic schemas before execution.
- Production settings reject non-HTTPS model/embedding endpoints.
- The compatibility and retry behavior is unit-tested; live hosted inference
  remains unverified until a provider key is available.

## 6. Hosted deployment runbook (owner actions)

Accounts required: Render, Vercel, Cloudflare Turnstile, Google AI Studio (or an
approved OpenAI-compatible provider), and the existing Supabase staging project.
No paid service is assumed. Follow this order to resolve the frontend-origin
dependency without placing secrets in git or chat.

1. **Create the provider key and Turnstile widget inputs**
   - In Google AI Studio create an API key for the staging project. Prefer a
     dedicated key with its own quota; keep it only in the secret store.
   - No provider key is needed in the repository or frontend build.
2. **Create the Vercel project and obtain its stable branch alias**
   - Import this repository in Vercel, set the project root to `frontend`,
     framework preset Next.js, and deploy the `integration/phase6` branch as a
     Preview deployment. An initial build succeeds without application env
     values; the app will not be functional yet.
   - Record the stable branch alias (`https://<branch-alias>.vercel.app`) from
     Project → Domains, not an ephemeral per-commit deployment URL. Turnstile
     and CORS must match this exact hostname.
3. **Create the Cloudflare Turnstile widget**
   - Add a widget for the Vercel branch-alias hostname (no scheme or path).
   - Store the secret key in the secret store; the site key is public and is
     supplied only to the Vercel build as `NEXT_PUBLIC_TURNSTILE_SITE_KEY`.
4. **Deploy the Render backend**
   - In Render create a Blueprint from this repository and branch
     `integration/phase6`; Render reads `render.yaml` (free plan, Singapore,
     Docker, health path `/api/ready`, Gemini endpoint/model values already
     pinned). If your Render workflow requires the default branch for
     Blueprints, create a Docker Web Service manually with root `backend`,
     Dockerfile `Dockerfile`, health `/api/ready`, and the same env values.
   - Supply the `sync: false` variables in Render:
     - `DATABASE_URL`: Supabase **session pooler** port `5432` with TLS
       (`sslmode=require`), never transaction port `6543`.
     - `BACKEND_CORS_ORIGINS`: `https://<branch-alias>.vercel.app` (exact
       origin, no trailing slash).
     - `TURNSTILE_SECRET_KEY`: the real Cloudflare widget secret.
     - `AGENT_MODEL_API_KEY` and `RAG_EMBEDDING_API_KEY`: the provider key(s).
   - `JWT_SECRET_KEY` is generated by the Blueprint. After deploy, record the
     HTTPS service URL and verify `/api/health` and `/api/ready` return 200,
     `/docs` is disabled (404), logs expose no secrets, and the instance runs
     as non-root. A Render free instance can cold-start; allow for wake-up.
5. **Set Vercel build variables and redeploy**
   - Add to the Preview environment (and Production only for an approved
     release): `NEXT_PUBLIC_API_URL=https://<render-service>.onrender.com`
     (no trailing slash) and `NEXT_PUBLIC_TURNSTILE_SITE_KEY=<widget site key>`.
   - Redeploy the branch. Confirm the homepage loads over HTTPS and browser
     network calls go to the Render HTTPS origin, with no CORS or mixed-content
     errors.
6. **Create a dedicated staging admin and approved knowledge corpus**
   - Register the staging admin account through the real hosted UI/Turnstile.
   - Promote only that exact email to `ADMIN` through an approved Supabase
     staging SQL/admin workflow:
     `UPDATE users SET role = 'ADMIN' WHERE email = '<staging-admin-email>';`
     verify exactly one row changed. Do not run `create_admin.py` against
     production (`ENVIRONMENT=production` refuses it), and do not reuse a
     production account.
   - Obtain a short-lived admin JWT through an approved secret workflow and
     upload only approved policy files to `POST /api/rag/documents` (multipart
     `file`, `source`, optional `title`) using
     `Authorization: Bearer <admin-token>`. No document-upload UI exists.
     Deactivate superseded documents via `DELETE /api/rag/documents/{id}`.
7. **Run hosted verification**
   - Run the real-Turnstile browser suite commands in section 4 against the
     hosted URLs using the staging admin; do not skip real Turnstile on a
     backend configured with a real secret. Clean disposable E2E rows
     afterwards.
   - Run the live model evaluation against the provider key
     (`uv run python scripts/evaluate_live.py --output evaluations/live_results.json`)
     and record routing accuracy/quotas. Run representative approved-corpus
     policy questions and verify citations/refusal behavior; the deterministic
     suite alone is not a hosted RAG evaluation.
   - Check backup/restore and network restrictions on Supabase, plus security
     headers and CORS from the hosted frontend. Configure centralized
     logs/metrics/alerts and shared rate limiting before multiple replicas.
8. **Release gate**
   - Confirm the local `orjson` shim backed by `meteorjson` is installed and
     `pip-audit` is clean; track the `meteorjson` maintenance cutoff
     (2027-05-31) and migrate before then.
   - Complete staging security/load/UAT, Turnstile production-domain challenge,
     backup restore test, and explicit owner approval before merging PR #8 to
     `main` or opening production traffic.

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
