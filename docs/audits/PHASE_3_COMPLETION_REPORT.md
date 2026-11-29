# Phase 3 verification and Phase 4 handoff

**Baseline** `9278646`
**Branch** `feat/phase3-agent-foundation`

## Implementation

Authenticated `POST /api/agent/chat` runs one LangGraph tool selection, validates arguments, executes the existing service, and responds from the service result. The three tools are `search_events`, `get_event_details` and `create_event`. Search and details keep the existing published-event rules. Creation requires an authenticated admin and the request's explicit `allow_create: true` option. It defaults to draft unless the supplied arguments set another supported status. The database creator is taken from the authenticated account.

## Run and verify

From `backend` with the local JWT secret exported:

```bash
uv sync --locked --extra dev
uv run --locked --extra dev python -m pytest -q
```

Without `TEST_DATABASE_URL`, the PostgreSQL tests skip. Use the isolated database setup in [the teammate manual](../TEAMMATE_SETUP_MANUAL.md), apply the migration there, and run pytest again with the application database URL separate from the test URL. The new PostgreSQL test creates a published event through the agent, then searches for it and retrieves its details. The test uses a deterministic selector and real database services.

## Verification results

- Python 3.12.14 with locked dependencies. Without a test database, 16 passed and 13 skipped.
- PostgreSQL 16.2 on loopback port 5434. Alembic applied `0001_initial_schema`. The full suite reported **29 passed, 0 skipped**, including both existing concurrency tests and the new agent integration test.
- The model transport was tested with simulated success and failure responses. The approved live provider and live-model demo are pending under ADR-009.

## Live model demonstration

After the team approves the provider under ADR-009, configure these in the backend environment:

| Variable | Value |
|---|---|
| `AGENT_MODEL_ENDPOINT` | Approved full Chat Completions URL with function-tool support |
| `AGENT_MODEL` | Approved model identifier |
| `AGENT_MODEL_API_KEY` | Provider credential when required |

Use a disposable local application database and its own migrated schema for the manual demonstration. Start the API, open `/docs`, and authorise with a local test account.

1. Send `{"message":"Search published events for Python"}` to `POST /api/agent/chat`.
2. Request details using a published event UUID from the response.
3. As a local admin, provide a unique title, valid venue UUID, start and end with explicit time zones, capacity, and `PUBLISHED` status. Set `allow_create` to `true`. Search again for the title.
4. Repeat the create request as a regular user and verify HTTP 403.

## Phase 4 handoff to Vishak

- `backend/app/api/agent.py` authenticates users and creates the selector from configuration.
- `backend/app/agent/graph.py` owns the graph and `AgentState`. It uses a selector protocol so orchestration tests can supply deterministic tool calls.
- `backend/app/agent/tools.py` defines the tool registry, argument schemas, and service adapters. Extend it with validated adapters and trusted user context. Apply per-tool authorisation for each new operation.
- The graph executes at most one tool per request. Phase 4 can extend routing to handle the next action after a tool result and add confirmation before destructive operations. Preserve the state fields used by later integration, including `retrieved_documents`.
