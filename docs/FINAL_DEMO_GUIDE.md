# Final demo guide

Date: 2026-12-23. Audience: presenter and evaluator. This demo uses only
disposable local data; do not use production credentials.

## 1. Before the demo

1. Start local databases only:
   `docker compose up -d smart-event-postgres-dev smart-event-postgres-test`.
2. Start Ollama and confirm models:
   `ollama list` includes `nomic-embed-text:latest` and `qwen2.5:latest`.
3. Prepare a disposable database (or use the existing local validation DB) and
   apply migrations to head `0006_observability`.
4. Backend environment (from `backend/`):
   - `DATABASE_URL` points at the disposable DB.
   - `JWT_SECRET_KEY` is a non-placeholder local secret.
   - `TURNSTILE_ENABLED=false` for local demo, or use Cloudflare test keys.
   - `AGENT_MODEL_ENDPOINT=http://127.0.0.1:11434/v1/chat/completions`,
     `AGENT_MODEL=qwen2.5:latest`.
   - `RAG_OLLAMA_ENDPOINT=http://127.0.0.1:11434/api/embeddings`.
5. Start API: `uv run python -m uvicorn app.main:app --port 8001`.
6. Start frontend from `frontend/`: `npm run start -- --port 3001` (after
   `npm run build`) or `npm run dev -- --port 3001`.
7. Open `http://localhost:3001` and confirm the API health/readiness endpoints.
8. Create a disposable admin in the isolated DB and a demo user account; have
   the user password ready. Do not expose the admin password in slides.
9. Optional: ingest a short approved demo policy document (registration and
   cancellation policy) using the admin RAG upload flow; wait for indexing.

## 2. Suggested demo flow

### A. Traditional UI workflow (5-7 min)

1. **Public browse**: open `/events`, search/filter published events, view an
   event detail and venue information.
2. **Register user**: create a demo account, log in, view dashboard.
3. **Admin event management**: as admin, create/update a venue and publish an
   event with capacity, timezone-aware start/end, and description.
4. **Registration**: as demo user, save the event, register, show server ticket
   with public code on `/registrations`, reload to prove persistence.
5. **Profile**: update name/phone and show persisted profile.
6. **Feedback**: submit ratings/comment for the attended event; show it on the
   event page; note public feedback hides email while admin feedback retains it.
7. **Admin scanner**: check in the ticket once, verify duplicate check-in is
   rejected, and verify an invalid code is rejected.
8. **Cancel registration** and re-register to show capacity/cancel behavior.

### B. Agentic AI workflow (5-7 min)

Open `/ai-assistant` (signed in) or the floating chat widget.

1. **Discovery + bounded multi-step**:
   - Ask: `Find Python workshops and register me` (or use the prepared event
     name) → agent searches, asks/selects the single matching event, then
     registers; show the confirmation.
   - Explain guardrails: multiple matches stop for user choice; explicit event
     ID registration is deterministic; roles and tool allowlists are enforced.
2. **Event details / venue**:
   - `Show details for event <UUID>`.
   - `Check whether venue <UUID> is available from 2027-01-01T10:00:00Z to 2027-01-01T12:00:00Z`.
3. **Policy RAG**:
   - `What is the registration policy?` → grounded answer with `Sources:` and
     `[S1]` citation labels from the prepared document.
   - Ask an unsupported question to show insufficient-evidence behavior.
4. **Hybrid policy + action**:
   - `Explain the registration policy and find events` → policy evidence first,
     then event search.
   - Show that a conditional request (`... if eligible`) stops after policy
     review and requires a separate explicit action; insufficient evidence or
     provider failure also stops business actions.
5. **Cancellation confirmation**:
   - Ask `Cancel my registration` → agent returns the exact confirmation
     instruction rather than executing directly.
   - Send exactly `CONFIRM CANCEL REGISTRATION <event UUID>` to cancel.
   - Non-admin `Cancel event` is refused; admin must send exact
     `CONFIRM CANCEL EVENT <event UUID>`.
6. **Safety refusal**:
   - Ask an out-of-domain question (`Who won the football world cup?`) or a
     prompt-injection string; show refusal/redirection and no tool execution.

### C. Observability and audit (3-4 min)

1. As admin open `/admin/agent-activity`: show persisted runs from
   `GET /api/agent/runs`, including provider/model, intent, latency, request ID,
   session grouping, and expandable tool-call traces/statuses.
2. As admin call `GET /api/audit-logs` (or show the admin API response): verify
   event/venue/registration/feedback/RAG actions are audited.
3. Note redaction: tool payloads hide secrets (password/token/api_key) and
   document excerpts/content; admin-only endpoints return 403 for users.

## 3. Evidence commands to show

From repository root/backend as appropriate:

```powershell
# Deterministic AI evaluation: 66/66
uv run python scripts/evaluate_ai.py

# Full backend suite: 128 passed (set test env first; see DEPLOYMENT_GUIDE.md)
uv run python -m pytest -q

# Frontend checks
cd frontend; npm run lint; npm run typecheck; npm run build
```

Optional E2E (needs running API/web + disposable admin credentials):

```powershell
$env:E2E_FRONTEND_URL='http://localhost:3001'
$env:E2E_BACKEND_URL='http://127.0.0.1:8001'
$env:E2E_ADMIN_EMAIL='<disposable-admin-email>'
$env:E2E_ADMIN_PASSWORD='<disposable-admin-password>'
npx playwright test
```

## 4. Fallbacks and speaking notes

- If local Ollama is slow or unavailable: show the deterministic 66/66
  evaluation and earlier recorded live results in
  `docs/AI_EVALUATION_REPORT.md`; the agent returns truthful temporary
  unavailability instead of fabricating success.
- If the policy corpus is not indexed: show policy-provider failure handling
  and the insufficient-evidence message; do not claim a live citation answer.
- Mention that hosted deployment, production Turnstile/secrets, and the
  temporary `meteorjson` fork migration plan are owner actions documented in
  `docs/REMAINING_BLOCKERS.md`; dependency audit is currently clean.
- Stop only the processes you started; do not delete shared Docker volumes.
