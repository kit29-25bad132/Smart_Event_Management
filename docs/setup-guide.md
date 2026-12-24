# Local setup

Use Windows PowerShell for the frontend and repository tasks. Use Ubuntu WSL2 for backend validation when the Linux virtual environment is the supported project environment.

## Backend — Windows PowerShell

```powershell
cd backend
uv sync --locked --extra dev
Copy-Item .env.example .env
uv run python -c "import fastapi, sqlalchemy, alembic, jwt; print('backend imports: PASS')"
uv run python -m pytest -q
uv run python -m uvicorn app.main:app --reload --port 8001
```

Use Python 3.12 and set a non-placeholder `JWT_SECRET_KEY` of at least 32
characters. On machines where native binaries are blocked, use the Docker/Linux
workflow instead of changing security policy.

`/api/ready` requires a reachable development PostgreSQL database configured in `backend/.env`; `/api/health` and `/docs` do not. Never copy production credentials into examples or tests.

## Backend — Ubuntu WSL2

```bash
cd /mnt/c/Users/kit29/Desktop/Smart_Event_Management/backend
export UV_PROJECT_ENVIRONMENT=/home/kit29/.venvs/smart-event-backend
uv sync --locked --extra dev
uv run python -c 'import fastapi, sqlalchemy, alembic, jwt; print("backend imports: PASS")'
uv run python -m pytest -v
uv run uvicorn app.main:app --host 127.0.0.1 --port 8001
```

Use the isolated PostgreSQL instructions in `docs/backend/phase2-wsl-validation.md` for integration tests. Do not run migrations or destructive tests against Supabase without explicit approval.

## Frontend

In a second terminal:

```powershell
cd frontend
Copy-Item .env.example .env.local
npm install
npm run typecheck
npm run build
npm run dev
```

Open `http://localhost:3001`. API checks: `http://localhost:8001/api/health` and `/api/ready`.

The frontend uses `NEXT_PUBLIC_API_URL` from `frontend/.env.local`. If a Windows production build reports `spawn EPERM`, repeat the build in WSL or a permitted local CI environment; do not weaken the build configuration to hide the failure.

Authentication uses Cloudflare Turnstile. For interactive local development, set the documented public test sitekey in `frontend/.env` and set `TURNSTILE_ENABLED=true` with Cloudflare's matching test secret in the uncommitted `backend/.env`. The browser sends the one-time token to the backend, which performs server-side verification. The deterministic local Playwright command may instead run the backend with `TURNSTILE_ENABLED=false`; its browser fixture still submits the token field, while backend tests cover enabled verification, invalid tokens and provider failures without paying or depending on an external provider. Keep `TURNSTILE_SECRET_KEY` out of frontend variables and source control. Production startup rejects disabled verification and Cloudflare test credentials; use a real production sitekey/secret pair there.

The JSON auth endpoints are `POST /api/auth/register` and `POST /api/auth/login` with `email`, `password`, and (when enabled) `turnstile_token`. Swagger's OAuth2 `Authorize` flow uses `POST /api/auth/token` with the email in the OAuth2 `username` field; when Turnstile is enabled, include a valid `turnstile_token` form field as well. `GET /api/auth/me` and `GET /api/users/me` require `Authorization: Bearer <access_token>`.

Run `alembic upgrade head` after pulling changes. The current head adds profile fields, saved events, feedback, user notifications, server-backed tickets and server-verified attendance. Events are publicly discoverable when published; venue listing and all administrative operations require authentication/authorization.

For a local administrator, run `python -m scripts.create_admin` from `backend`. It prompts for the password without accepting it as a command-line argument and refuses to run when `ENVIRONMENT=production`.

For local browser acceptance, install the project-scoped Playwright dependency and use the installed Google Chrome channel:

```powershell
cd frontend
npm ci
$env:E2E_ADMIN_EMAIL = "e2e-admin@integration.example.com"
$env:E2E_ADMIN_PASSWORD = "<isolated-local-admin-password>"
npx playwright test
```

The suite uses an isolated, uniquely named test user and event records, stubs the client Turnstile widget with Cloudflare's documented test token, and still exercises the real backend verification path. Screenshots, traces, videos and the HTML report are written under `%TEMP%\smart-event-management-playwright` by default; set `E2E_ARTIFACT_DIR` to choose another ignored output directory.
