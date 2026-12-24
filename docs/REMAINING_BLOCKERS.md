# Remaining blockers and owner actions

Date: 2026-12-24. Local implementation and local validation are complete for the
repository scope below. The managed Supabase database is now provisioned,
migrated to `0006_observability`, and exercised by the full browser E2E suite
through a local API/frontend; hosted application deployment and production
controls remain open and prevent claiming hosted/production completion.

| Area | Status | Blocker | Owner action / exit criteria |
|---|---|---|---|
| Temporary `meteorjson` fork lifecycle | **OPEN — supply-chain maintenance (advisories remediated)** | Upstream `orjson` has no fixed release; the project installs local shim `backend/vendor/orjson_compat` (`3.13.0+meteorjson`) backed by Trail of Bits `meteorjson==3.13.0`, maintained through 2027-05-31. | Before 2027-05-31 migrate dependencies to standard-library `json`/`jiter` or an upstream fixed release and remove the shim; re-run `uv pip check` and `pip-audit` before each release. No unresolved `orjson` advisories are accepted. |
| Managed PostgreSQL / Supabase | **STAGING DB READY - app integration/ops follow-up** | Supabase project `urnmqiwdzjxjurxvdezl` (PostgreSQL 17.12, session pooler, TLS) migrated `0001` -> `0006_observability`; pgvector `0.8.2` installed; schema/constraints verified; full E2E passed against it and disposable test data was removed afterward. Credentials remain only in ignored/private files. | Keep connection URI in the deployment secret manager, verify backup/restore and network/role restrictions, and re-run `alembic current` + `/api/ready` after hosted backend deployment. |
| Hosted FastAPI | **BLOCKED - account/secrets unavailable** | Docker image built and smoke-tested locally; `backend/Dockerfile` now honors platform `PORT`; `render.yaml` blueprint added; local API + built frontend passed 7/7 E2E against Supabase. No hosted runtime token/account or production env values. | Deploy backend image/service with strong JWT secret, exact CORS origins, DB pooling, production Turnstile keys, hosted model/embedding keys, and non-root runtime; smoke test HTTPS health/readiness/API. |
| Hosted LLM/embedding provider | **BLOCKED — provider approval/credentials unavailable** | Local Ollama `qwen2.5:latest`/`nomic-embed-text:latest` validated; production provider and keys not available. | Configure approved OpenAI-compatible model and embedding provider, ingest/re-embed approved policy corpus with production model, run live evaluation and latency/cost checks. |
| Vercel/frontend hosting | **BLOCKED — project/account access unavailable** | Production build passes locally (22 routes); no hosted project/domain/Turnstile site configuration. | Set `NEXT_PUBLIC_API_URL` and real Turnstile site key, deploy, verify security headers, login, CORS, chat, and scanner camera policy. |
| Production acceptance / staging UAT | **BLOCKED — hosted environment required** | No staging deployment, load/penetration test, backup restore drill, or stakeholder sign-off. | Complete staging security/load/UAT, Turnstile production-domain challenge, backup restore test, and explicit release approval. |
| Approved policy corpus + RAG groundedness evaluation | **OPEN — content/eval gap** | Earlier live RAG matrix showed retrieval recall gaps for some paraphrases and used a synthetic fixture; structural citation tests pass. | Supply approved policy/FAQ documents, tune/evaluate retrieval with representative queries, document sufficient evidence/recall thresholds. |
| Multi-replica rate limiting / monitoring | **OPEN — production operations** | Rate limiter is in-process memory; no shared store/metrics/tracing backend configured. | Configure gateway/shared rate limit, centralized logs/metrics/alerts, retention, and incident runbooks. |
| Admin E2E credentials for hosted/staging | **LOCAL ONLY** | Admin browser tests pass locally with a disposable isolated account. Supabase staging E2E also used a randomly generated disposable admin and removed it during verified cleanup; no production admin is shared. | Create a dedicated staging admin via approved secret process; run hosted E2E without committing/sharing credentials. |

## Latest update (2026-12-24)

- Supabase staging DB migrated and full browser E2E passed against it through a
  local API/frontend; temporary test data removed and cleanup verified.
- `backend/Dockerfile` updated to honor platform `PORT`; `render.yaml` staging
  blueprint added; CI workflow gained `pip-audit` and Docker build/smoke jobs.
  Remote GitHub Actions run `51598840114` passed frontend, backend (including
  `pip-audit`, migration, full pytest), and Docker build/smoke jobs.
- Assistant account-history race fixed by synchronous JWT-subject keying and
  immediate persistence; frontend lint/typecheck/build and `npm audit` pass.
- Hosted FastAPI/Render account authentication, Vercel auth, hosted model/
  embedding API keys, and production Turnstile keys are still unavailable, so
  hosted deployment and production acceptance remain blocked.

## Explicitly not blocked (locally verified)

- Supabase staging database: PostgreSQL 17.12, Alembic head `0006_observability`,
  `pgvector 0.8.2` in `public`, all application tables/constraints/indexes
  verified; all smoke/E2E rows removed afterward (`public` app tables at 0 rows).
- Hosted-persistence browser E2E: **7 passed** with local API + built frontend
  wired to Supabase and a disposable admin; covered auth, admin venue/event
  creation, registration, persistence, profile/notifications, feedback, ticket
  cancel/reactivate, scanner check-in, capacity/rollback, error handling, and
  cross-account assistant-history isolation. Cleanup verified 0 remaining rows.
- Assistant history fix: keyed local history by the JWT `sub` synchronously and
  persisted immediately on each change, eliminating a race where a slow
  `/api/users/me` response or early account switch could drop/leak history.
- Backend full regression: 128 passed in 27.70s on PostgreSQL at `0006_observability`
  (prior disposable local DB run); current workspace unit run: 101 passed, 27
  skipped because `TEST_DATABASE_URL` was not configured locally.
- Frontend lint, typecheck, production build: passed (22 routes); `npm audit`
  reports 0 vulnerabilities.
- Browser E2E: 7 passed against local API/frontend with disposable admin and
  local PostgreSQL; 7 passed again against Supabase-backed local deployment.
- Deterministic AI evaluation: 66/66 passed.
- Live local-model routing smoke subset: 10/10 passed on `qwen2.5:latest`
  (10 cases, 8 real selector calls).
- Guardrail suite: 28 adversarial cases passing.
- Remote GitHub Actions run `51322771451` passed both frontend and backend jobs.
- Docker images rebuilt after observability changes and smoke-tested: API
  `/api/ready` 200 as non-root `app`, web `/` 200 as non-root `node`, security
  headers present; smoke containers removed.
- Observability persistence, audit logs, secret/document redaction, inactive
  login rejection, avatar validation, public feedback privacy, SQL-injection
  literalized search, and DB check constraints are covered by tests.
- `pypdf` `CVE-2026-150312` remediated by locking `pypdf 7.4.2`; `orjson`
  advisories remediated via the local `meteorjson`-backed compatibility shim;
  `pip-audit` reports **0 known vulnerabilities** and `uv pip check` passes.
- Backend Docker image rebuilt with the shim and smoke-tested: `/api/ready` 200
  as non-root `app`, `orjson` import via `meteorjson` succeeded.
