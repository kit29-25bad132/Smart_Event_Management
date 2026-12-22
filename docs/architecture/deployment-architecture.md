# Deployment architecture

Proposed deployment: Next.js hosted frontend → HTTPS FastAPI service → private managed PostgreSQL with pgvector. Secrets come from the hosting secret manager.

## Containers and startup

- Build the backend image from `backend/Dockerfile` (`uv sync --locked --no-dev`, non-root `app` user, health check on `/api/ready`). Run `alembic upgrade head` as a release migration step before serving traffic.
- Build the frontend image from `frontend/Dockerfile`; pass `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_TURNSTILE_SITE_KEY` as build arguments. The runtime image is non-root and exposes a `/` health check.
- Backend configuration is environment-driven; production (`ENVIRONMENT=production`) rejects placeholder JWT secrets, disabled rate limiting, and disabled or test Cloudflare Turnstile credentials. Use a strong JWT secret and real Turnstile keys from the hosting secret manager.
- If using PgBouncer in transaction mode set `DATABASE_USE_PGBOUNCER=true`; set `TRUST_PROXY_HEADERS=true` only behind a trusted reverse proxy.
- `GET /api/health` is liveness; `GET /api/ready` verifies database connectivity. Keep API docs disabled (`ENABLE_API_DOCS=false`) in production if not needed publicly.
- The built-in rate limiter is per-process/in-memory; multi-replica deployments should enforce shared limits at the gateway or replace it with a shared store.
- Ollama requires the `nomic-embed-text` model; alternatively configure `RAG_EMBEDDING_PROVIDER=openai_compatible` with endpoint/model/API key. The event assistant model is configured separately and may be left unset for deterministic-only operations.

## CI and release gates

`.github/workflows/validation.yml` runs frontend `npm ci`, `npm audit --audit-level=high`, lint, typecheck and production build, plus backend locked dependency sync, `pip check`, an Alembic migration against an isolated pgvector service and the full pytest suite. Hosted CI, staging deployment, production Turnstile verification, shared-database migration and release approval remain owner actions. Four transitive `orjson==3.13.0` advisories remain unresolved and require owner risk acceptance or an upstream patch before security approval.

