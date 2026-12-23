# Security audit report

Date: 2026-12-23. Branch: `integration/phase6`.
Scope: repository code, authentication/authorization paths, API data exposure,
agent/tool boundaries, observability persistence, file/config hygiene, frontend
server-backed behavior, and test evidence. This is an engineering audit, not a
formal penetration test or production certification.

## 1. Summary

**Local engineering verdict: materially strengthened; production approval remains
blocked by unresolved transitive `orjson` advisories and unprovisioned hosted
environment controls.**

Remediated in this continuation:

| Finding | Severity | Fix | Regression evidence |
|---|---|---|---|
| Inactive users could obtain a JWT through login | High | Login rejects `not user.is_active` with generic 401 `Invalid email or password` in `backend/app/services/auth_service.py` | `test_inactive_user_cannot_login_and_avatar_validation` |
| Avatar field rejected valid large resized data URL / lacked scheme validation | Medium | `avatar_url` limit raised to 1,000,000 and validator permits only base64 PNG/JPEG/WEBP data URLs or http(s) URLs; empty string becomes `None` in `backend/app/schemas/user.py` | Same integration test (stores ~4 KB data URL; rejects `javascript:`) |
| Public event feedback leaked attendee email | Medium | Public `GET /api/events/{event_id}/feedback` omits `user_email` and falls back to `Verified attendee`; admin `GET /api/feedback` retains email in `backend/app/api/application.py` | `test_public_event_feedback_hides_email_but_admin_keeps_it` |
| Agent observability was in-memory/non-persistent | Medium | Added `agent_sessions`, `agent_runs`, `tool_calls`, `audit_logs` with Alembic `0006_observability`, request ID/session grouping and admin-only listing | Full backend suite + observability/audit integration tests |
| Observability could persist secrets or document content | High | `observability_service.py` recursively redacts keys such as password/token/api_key/authorization and document `excerpt`/`content`, bounds stored sizes, and sanitizes errors | `test_observability_redacts_secrets_and_document_content` |
| Policy prose could inject confirmation commands into UI/agent response | High | Policy answers rewrite `CONFIRM CANCEL EVENT/REGISTRATION` to neutral wording; retrieved text never enters business selector; actionable conditional policy requests stop before writes in `backend/app/agent/graph.py` | Guardrail tests + `policy_56`/`policy_57` deterministic cases |
| Search/input SQL injection | High if present | SQLAlchemy parameterized queries used; adversarial strings searched against real PostgreSQL and treated as literals; table and records preserved | `test_event_search_treats_sql_injection_payloads_as_literal` |
| Venue reads unnecessarily required auth for public product flows | Low/informational | `GET /api/venues` and `GET /api/venues/{venue_id}` are public; availability remains authenticated | `test_public_venue_reads_and_database_check_constraints` |
| Database allowed impossible capacities / invalid time ranges / ratings | Medium data integrity | Migration `0006_observability` adds check constraints `capacity > 0`, `ends_at > starts_at`, and feedback ratings range 1-5 | DB integration test rejects capacity 0 with `IntegrityError` |

Existing controls re-verified:

- JWT authentication, Argon2 password hashing, normalized emails, duplicate-email
  409 handling, RBAC (`require_admin`), ownership checks, and row-lock/capacity
  protection from prior phases remain covered by integration tests.
- Agent tools never receive database connections; the LLM selects from an
  allowlist of schemas; admin tools are omitted for non-admins; `create_event`
  requires explicit `allow_create`; cancellation tools are never exposed to the
  model and require exact confirmation strings.
- Registration requires an explicit request, an event UUID supplied by the user
  or single verified search result, and blocks condition words (`if`, `unless`,
  `provided`, `eligible`) in the register path.
- Policy answers must return validated supplied citations; fabricated citations
  and transaction-success claims are rejected/covered by tests.
- Request ID and security headers middleware, sanitized validation errors,
  sliding-window rate limit envelopes with `Retry-After`, and production config
  guards are present from the prior hardening pass.
- Frontend is server-backed only; removed mock/local-storage business data;
  browser history isolation between accounts is tested.
- No secret files are staged or tracked; `.env` files remain ignored. The values
  used for local tests/validation are disposable local-only values.

## 2. Agent and AI-specific security

The 28 adversarial tests in `backend/tests/test_guardrails.py` cover:

- Out-of-domain refusal and redirection.
- Prompt-injection attempts asking for system prompt or shell behavior.
- Unauthorized admin tool selection and unknown tool names.
- Malformed arguments, extra fields, invalid UUID/time ranges, repeated tool
  call limits, and explicit-event-ID requirements.
- Conditional registration with no write.
- Cross-user and admin-only cancellation attempts, including extra instructions
  after a confirmation command.
- Indirect prompt injection through fetched/policy content, policy provider
  failure, and confirmation-command neutralization in policy prose.
- Role/tool exposure with `allow_create` false/true.

The deterministic suite (`docs/AI_EVALUATION_REPORT.md`) passes 66/66 and the
live local-model routing subset passes 10/10. These results are evidence for the
tested cases only; they are not a guarantee against all adversarial language or
semantic prompt injection.

## 3. Residual risks and blocked items

1. **Transitive `orjson==3.13.0` advisories** (`PYSEC-2026-4403` through
   `PYSEC-2026-4406`) remain unresolved. Fresh `pip-audit` output shows
   vulnerabilities in one package only (`orjson`; advisory IDs appear duplicated
   across audit sources). PyPI exposes no newer fixed release and `orjson` is
   transitive through the LangGraph/LangSmith/LangChain dependency graph, not a
   direct project dependency. Mitigation: do not use `orjson` directly; keep
   untrusted input schema-validated; re-check advisories and evaluate a framework
   upgrade/fork before production release. Formal security acceptance by the
   owner is required.
   - A fresh audit also identified `pypdf` `CVE-2026-150312` (fixed in 7.2.0);
     this was remediated by raising `pypdf` to `>=7.2,<8` and locking `7.4.2`.
   - The synced environment now uses locked `pytest==9.2.0` and
     `pytest-asyncio==1.5.0` (the stale local venv initially showed 8.4.2/0.26.0;
     after `uv sync --locked --extra dev`, the earlier pytest advisory is gone).
2. **Production identity/CAPTCHA/secrets**: real Cloudflare Turnstile site/secret
   keys, strong unique JWT secret, HTTPS-only origins, database credentials, and
   provider API keys must be provisioned by the deployment owner. Local validation
   used TURNSTILE_ENABLED=false and disposable values.
3. **Hosted deployment and acceptance**: hosted database, API, LLM/embedding
   provider, Vercel frontend, backups/monitoring, and staging penetration/load
   checks are not performed in this workspace. Remote GitHub Actions CI passed
   run `51322771451` on `integration/phase6`.
4. **Rate limiting** is in-process memory per replica; production multi-replica
   deployments should move limits to a shared gateway/store.
5. **RAG groundedness corpus**: an approved policy corpus and a larger semantic
   evaluation are still needed; the existing live RAG matrix showed retrieval
   recall limitations for some paraphrases. Structural citation checks do not
   prove every answer is semantically entailed.
6. **Admin E2E credentials**: browser admin tests now pass with a disposable
   local admin account; those credentials are not production credentials and
   must not be provisioned in hosted environments.

## 4. Verification commands run

- Backend full suite on disposable PostgreSQL at head `0006_observability`:
  `128 passed in 30.45s`; remote CI run `51322771451` also passed.
- Frontend: `npm run lint`, `npm run typecheck`, `npm run build` (22 routes).
- Browser E2E: `7 passed` against local API/frontend and disposable DB.
- AI evaluation: deterministic `66/66`; live local routing `10/10`.
- Docker images rebuilt after observability changes and smoke-tested: API
  `/api/ready` 200 as non-root `app`, web `/` 200 as non-root `node`, security
  headers present; smoke containers removed afterward.
- CI dependency check fixed to `uv pip check`; remote frontend/backend jobs pass.
