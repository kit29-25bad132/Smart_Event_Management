# Agentic AI Smart Event Management System

Phase 0 establishes the development foundation for an internship project that will grow into an event-management platform with agentic AI workflows.

## Implemented now

- Next.js, React, TypeScript, and Tailwind landing page
- FastAPI application with `/api/health` and `/api/ready`
- Environment-based frontend API URL and backend CORS
- Basic backend tests and Windows PowerShell setup documentation
- Phase 2 non-AI backend foundation: PostgreSQL/SQLAlchemy/Alembic design, JWT authentication, RBAC, venues, events and registrations

## Phase 3 — Agent foundation

Phase 3 adds an assistant to the FastAPI backend. A signed-in user can ask it to search published events or look up an event by ID. An admin can also ask it to create an event by setting `allow_create` to `true` in the request.

### How a request works

1. `POST /api/agent/chat` checks the user's login and role.
2. The LangGraph workflow asks the configured model to select one of the available tools and provide its arguments.
3. The backend validates those arguments and calls the existing Phase 2 event service. The service still checks rules such as venue capacity and booking conflicts.
4. The assistant returns a short message and the tool result. For example, a search returns matching events from the database.

The graph is in `backend/app/agent/graph.py`, and the tool definitions are in `backend/app/agent/tools.py`.

### Run the backend tests

Set the local JWT secret as described in the [teammate setup manual](docs/TEAMMATE_SETUP_MANUAL.md). Then run these commands from the repository root in WSL:

```bash
cd backend
uv sync --locked --extra dev && uv run --locked --extra dev python -m pytest -q
```

- Without a local test database: **16 passed, 13 skipped**.
- With isolated PostgreSQL 16: **29 passed**. One integration test creates a published event through the assistant, then searches for it and looks up its details.

The tests simulate the model response. A live demo still needs the team to confirm the provider and model under ADR-009. See the [Phase 3 report](docs/audits/PHASE_3_COMPLETION_REPORT.md) for local configuration, demo steps, and the handoff to Phase 4.

## Stack

The frontend uses Next.js, React, TypeScript and Tailwind CSS. The backend uses FastAPI, Pydantic, PostgreSQL, SQLAlchemy, Alembic and LangGraph. Backend tests use pytest.

## Setup

Windows PowerShell, Git, Node.js 24+, npm 11+, Python 3.12–3.14, and optionally Docker. Follow [docs/setup-guide.md](docs/setup-guide.md). Real `.env` files are ignored.

## Validation

Backend (Windows): `cd backend; .venv\Scripts\Activate.ps1; python -m pytest -v`. Frontend: `cd frontend; npm run typecheck; npm run build`. A successful readiness check additionally requires a configured, reachable development PostgreSQL database. Run both applications to verify the browser status card reports `connected`.

See [docs/architecture.md](docs/architecture.md) and [docs/development-roadmap.md](docs/development-roadmap.md).

Backend implementation details are in [docs/backend/backend-setup.md](docs/backend/backend-setup.md).
