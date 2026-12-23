# Remaining blockers and owner actions

Date: 2026-12-23. Local implementation and local validation are complete for the
repository scope below. These items remain open and prevent claiming hosted/
production completion.

| Area | Status | Blocker | Owner action / exit criteria |
|---|---|---|---|
| Temporary `meteorjson` fork lifecycle | **OPEN — supply-chain maintenance (advisories remediated)** | Upstream `orjson` has no fixed release; the project installs local shim `backend/vendor/orjson_compat` (`3.13.0+meteorjson`) backed by Trail of Bits `meteorjson==3.13.0`, maintained through 2027-05-31. | Before 2027-05-31 migrate dependencies to standard-library `json`/`jiter` or an upstream fixed release and remove the shim; re-run `uv pip check` and `pip-audit` before each release. No unresolved `orjson` advisories are accepted. |
| Hosted PostgreSQL / Supabase | **BLOCKED — credentials/project unavailable** | No hosted DB connection or service credentials in this workspace. Local PostgreSQL 16 + pgvector compatibility and migrations are verified through `0006_observability`. | Provision managed Postgres/Supabase, restrict network/TLS, store URL in secret manager, back up, migrate to `0006_observability`, verify `alembic current` and `/api/ready`. |
| Hosted FastAPI | **BLOCKED — account/secrets unavailable** | Docker image built and smoke-tested locally; no hosted runtime or production env values. | Deploy backend image/service with strong JWT secret, exact CORS origins, DB pooling, production Turnstile keys, and non-root runtime; smoke test HTTPS health/readiness/API. |
| Hosted LLM/embedding provider | **BLOCKED — provider approval/credentials unavailable** | Local Ollama `qwen2.5:latest`/`nomic-embed-text:latest` validated; production provider and keys not available. | Configure approved OpenAI-compatible model and embedding provider, ingest/re-embed approved policy corpus with production model, run live evaluation and latency/cost checks. |
| Vercel/frontend hosting | **BLOCKED — project/account access unavailable** | Production build passes locally (22 routes); no hosted project/domain/Turnstile site configuration. | Set `NEXT_PUBLIC_API_URL` and real Turnstile site key, deploy, verify security headers, login, CORS, chat, and scanner camera policy. |
| Production acceptance / staging UAT | **BLOCKED — hosted environment required** | No staging deployment, load/penetration test, backup restore drill, or stakeholder sign-off. | Complete staging security/load/UAT, Turnstile production-domain challenge, backup restore test, and explicit release approval. |
| Approved policy corpus + RAG groundedness evaluation | **OPEN — content/eval gap** | Earlier live RAG matrix showed retrieval recall gaps for some paraphrases and used a synthetic fixture; structural citation tests pass. | Supply approved policy/FAQ documents, tune/evaluate retrieval with representative queries, document sufficient evidence/recall thresholds. |
| Multi-replica rate limiting / monitoring | **OPEN — production operations** | Rate limiter is in-process memory; no shared store/metrics/tracing backend configured. | Configure gateway/shared rate limit, centralized logs/metrics/alerts, retention, and incident runbooks. |
| Admin E2E credentials for hosted/staging | **LOCAL ONLY** | Admin browser tests pass locally with a disposable isolated account; no production admin should be shared. | Create a dedicated staging admin via approved secret process; run E2E without committing/sharing credentials. |

## Explicitly not blocked (locally verified)

- Backend full regression: 128 passed in 27.70s on PostgreSQL at `0006_observability`.
- Frontend lint, typecheck, production build: passed (22 routes).
- Browser E2E: 7 passed against local API/frontend with disposable admin.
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
