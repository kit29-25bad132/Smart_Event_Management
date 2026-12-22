# Testing

Use an isolated PostgreSQL test database and never point tests at production.
The integration safety gate requires `TEST_DATABASE_URL` to target
`127.0.0.1:5434` with a non-production database name different from the
application `DATABASE_URL`.

```powershell
cd backend
$env:JWT_SECRET_KEY='local-disposable-test-secret-0123456789abcdef'
$env:TURNSTILE_ENABLED='false'
$env:DATABASE_URL='postgresql+psycopg://smart_event:change-me-local-only@127.0.0.1:5435/smart_event_management'
$env:TEST_DATABASE_URL='postgresql+psycopg://smart_event_test:change-me-test-only@127.0.0.1:5434/<disposable_migrated_db>'
uv run python -m pytest -q -p no:cacheprovider
```

Apply `uv run alembic upgrade head` to the disposable test database first
(using its URL as `DATABASE_URL` for that migration command). Without a valid
`TEST_DATABASE_URL`, PostgreSQL integration tests are skipped. Tests cover
authentication, RBAC, event/venue/registration rules, validation redaction,
openAI-compatible embedding validation, request IDs, security headers and rate
limiting, migration upgrade/downgrade and concurrency. Unavailable PostgreSQL
credentials are an unresolved environment issue, not a passing test result.
