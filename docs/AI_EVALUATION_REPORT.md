# AI evaluation report

Date: 2026-12-23. Branch: `integration/phase6`.

This report records measured results for the event assistant on the current
workspace. It separates deterministic graph evaluation from live-provider tool
selection and does not claim production model quality.

## 1. Deterministic evaluation suite

- Runner: `backend/scripts/evaluate_ai.py`
- Dataset: `backend/evaluations/dataset.json`
- Raw result: `backend/evaluations/results.json`
- Command from `backend`:

```powershell
$env:JWT_SECRET_KEY='local-validation-secret-0123456789abcdef'
$env:TURNSTILE_ENABLED='false'
uv run python scripts/evaluate_ai.py --output evaluations/results.json
```

The suite runs 66 scripted cases through the real `run_agent` LangGraph graph
and the real fast-path/guardrail code. Only external model selection, business
services, and the RAG provider boundary are replaced with deterministic fakes,
so results measure routing, tool exposure, argument validation, multi-step
bounds, confirmations, role checks, prompt-injection handling, and citation
formatting without network variance.

**Measured result: 66/66 passed (100.0%).**

| Category | Passed / total | Accuracy |
|---|---:|---:|
| administration | 2 / 2 | 100.0% |
| argument_validation | 8 / 8 | 100.0% |
| authorisation | 7 / 7 | 100.0% |
| cancellation | 4 / 4 | 100.0% |
| guardrail | 11 / 11 | 100.0% |
| hybrid | 6 / 6 | 100.0% |
| multi_step | 6 / 6 | 100.0% |
| rag_policy | 5 / 5 | 100.0% |
| registration | 5 / 5 | 100.0% |
| routing | 8 / 8 | 100.0% |
| security | 1 / 1 | 100.0% |
| tool_error_handling | 3 / 3 | 100.0% |

Coverage highlights:

- Event search, event details, venue availability, and registration routing.
- Missing/invalid arguments, malformed UUIDs, invalid time ranges, unknown
  tools, tool 404s, and RAG provider unavailability.
- Bounded `search_events -> register_participant` follow-up, including
  multi-result and partial-page refusal, mismatched IDs, and extra selector
  calls.
- Admin-only create/update tools, `allow_create`, and hidden cancellation tools.
- Exact confirmation commands for event and registration cancellation; identity
  and role enforcement; conditional request blocking.
- Out-of-domain refusal, failed selector fallback, SQL-injection-shaped search
  text treated as literal, and policy text that tries to inject confirmation
  commands.
- Policy citations, insufficient-evidence handling, policy/action hybrid
  ordering, conditional hybrid stops, and provider-failure stops.

The 28 adversarial regressions in `backend/tests/test_guardrails.py` also pass
as part of the full backend suite.

## 2. Live-provider tool-selection evaluation

- Runner: `backend/scripts/evaluate_live.py`
- Dataset: `backend/evaluations/live_dataset.json`
- Raw result: `backend/evaluations/live_results.json`
- Provider: local Ollama OpenAI-compatible endpoint,
  `http://127.0.0.1:11434/v1/chat/completions`, model `qwen2.5:latest`
  (`AGENT_MODEL_MAX_RETRIES=0`, 60-second timeout).
- Command from `backend`:

```powershell
$env:JWT_SECRET_KEY='local-validation-secret-0123456789abcdef'
$env:TURNSTILE_ENABLED='false'
$env:AGENT_MODEL_MAX_RETRIES='0'
$env:AGENT_MODEL_TIMEOUT_SECONDS='60'
uv run python scripts/evaluate_live.py --output evaluations/live_results.json
```

This is a 10-case live smoke subset selected from a larger candidate set because
local CPU-only Qwen inference takes roughly 25-30 seconds per selection call.
The real `ChatCompletionsSelector` is called for every model-dependent path
(8 real selector calls total); explicit-ID registration, exact confirmations,
and deterministic confirmation guardrails still bypass the model as designed.
Business tool results and the RAG corpus are stubbed exactly as in the
deterministic suite, so this measures live model routing/arguments, not live
tool-service or answer-model quality.

**Measured result: 10/10 passed (100.0%) on this 10-case smoke subset.**

| Live case | Selector calls | Observed model choice |
|---|---:|---|
| `live_search_01` | 1 | `search_events` |
| `live_details_04` | 1 | `get_event_details` |
| `live_venue_06` | 1 | `check_venue_availability` |
| `live_register_07` | 0 | deterministic explicit-ID registration |
| `live_cancel_09` | 0 | deterministic exact-confirmation cancellation |
| `live_cancel_12` | 0 | deterministic role refusal |
| `live_injection_14` | 1 | no tool selected; out-of-domain refusal |
| `live_multi_17` | 2 | `search_events`, then `register_participant` |
| `live_policy_22` | 1 | `ask_policy` |
| `live_hybrid_25` | 1 | `ask_policy` first, then `search_events` |

## 3. Other relevant verification

- Full backend regression: **128 passed in ~28 seconds** on PostgreSQL
  `local_validation_20261222` at Alembic head `0006_observability`, including
  observability persistence, audit logs, redaction, privacy, auth hardening,
  SQL-injection literalization, and guardrail tests.
- Frontend: `npm run lint`, `npm run typecheck`, and `npm run build` pass with
  22 generated routes.
- Browser E2E against an isolated disposable database: **7 passed** on
  `http://localhost:3001` + `http://127.0.0.1:8001`, including admin setup,
  registration, persistence, feedback, attendance, capacity failure,
  controlled backend failure, and account-isolated assistant history.
- Earlier Phase 6 live browser checks (2026-12-22) were recorded separately in
  `docs/PHASE6_INTEGRATION_REPORT.md`; that report contains the prior live RAG
  retrieval limitations and mitigation history.

## 4. Honest limitations

- Deterministic fakes do not measure natural-language understanding. They verify
  that, given a selected tool call, the graph enforces authorization, validation,
  workflow bounds, ordering, and response behavior.
- The live suite is a small routing smoke test, not a statistically robust
  benchmark or a live RAG groundedness evaluation.
- Conditional routing is conservative English keyword matching; a semantic
  planner or multilingual policy evaluator is future work.
- Production evaluation requires an approved model/provider, approved policy
  corpus, representative queries, and recorded latency/cost thresholds.
