## Phase 4 — Event Operations Agent

Phase 4 extends the initial LangGraph agent foundation with event-management operations. The assistant can interpret user requests, select validated tools, and execute operations through the existing backend services.

### Implemented Operations

The Event Operations Agent provides eight tools:

1. `search_events` — Search published events.
2. `get_event_details` — Retrieve details of a published event.
3. `create_event` — Create events with administrator authorization.
4. `update_event` — Update existing events with administrator authorization.
5. `cancel_event` — Cancel events with administrator authorization and explicit confirmation.
6. `check_venue_availability` — Check venue booking conflicts for a requested time range.
7. `register_participant` — Register the authenticated user for an event.
8. `cancel_registration` — Cancel the authenticated user's own registration with explicit confirmation.

### Agent Workflow

1. An authenticated user sends a natural-language request through `POST /api/agent/chat`.
2. The LangGraph workflow determines the appropriate operation and selects an available tool.
3. Pydantic validates the tool arguments.
4. The tool adapter invokes the existing event or registration service.
5. Backend services enforce business rules and interact with PostgreSQL.
6. The assistant returns the operation result to the user.

### Security and Validation

- JWT-based authentication identifies the current user.
- Administrator-only event management operations enforce role-based authorization.
- Registration operations use the authenticated user's identity rather than a user ID supplied in the prompt.
- Event timestamps must be timezone-aware, and start time must precede end time.
- Venue conflicts and capacity constraints are validated by backend services.
- Cancellation requires an explicit confirmation command.

### Testing

The Phase 4 implementation was validated with agent tests and PostgreSQL integration tests. The Phase 4 development run completed with **40 tests passed**.

### Implementation Files

- `backend/app/agent/tools.py`
- `backend/app/agent/graph.py`
- `backend/app/agent/model.py`
- `backend/app/api/agent.py`
- `backend/app/core/dependencies.py`
- `backend/app/services/event_service.py`
- `backend/app/schemas/event.py`
- `backend/tests/test_agent.py`
- `backend/tests/test_integration_postgres.py`

Phase 4 was merged into the `main` branch through Pull Request #2.

See [Phase 4 Pull Request](https://github.com/kit29-25bad132/Smart_Event_Management/pull/2).

## Phase 5 — Knowledge RAG

The backend now includes admin-only ingestion for approved UTF-8 Markdown, TXT,
HTML, and PDF policy/FAQ documents; versioned storage and chunk embeddings in
PostgreSQL pgvector; and an authenticated question endpoint that returns
evidence citations or an insufficient-evidence response. No policy documents
are seeded: the team must provide approved content before retrieval can answer
project-specific policy questions.

Configure `RAG_OPENAI_API_KEY` for `text-embedding-3-small` embeddings and the
existing agent model settings for answer generation. Apply the new Alembic
migration before using the RAG endpoints. See
[`docs/rag/rag-specification.md`](docs/rag/rag-specification.md) and
[`docs/api/ai-api.md`](docs/api/ai-api.md) for details.
