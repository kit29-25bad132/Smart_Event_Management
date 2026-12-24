# Requirements traceability matrix

Date: 2026-12-24. Branch: `integration/phase6`.
Source of truth for product scope:
`documents/Infosys_Agentic_AI_Smart_Event_Management_Complete_Roadmap.pdf`
(official roadmap), with repository design/audit docs as implementation evidence.
This matrix supersedes the historical Phase 0-2 working matrix in
`docs/audits/REQUIREMENTS_TRACEABILITY_MATRIX.md` for final status, while that
file remains as an earlier audit record.

Status legend: **PASS (local)** = implemented and locally verified; **PARTIAL** =
implemented locally with a release/prep step remaining; **BLOCKED** = external
owner action required; **DEFERRED** = outside current release scope.

| Roadmap source | Requirement | Status | Evidence / tests | Remaining gap |
|---|---|---|---|---|
| §3 Authentication & Users | Registration/login, JWT, password hashing, RBAC, profile | PASS (local) | Auth/users APIs, Argon2/JWT, inactive-login rejection, avatar validation; remote full backend suite **138 passed**, including production provider/Turnstile contract tests | Production secrets/Turnstile owner provisioning |
| §3 Event Management | Create/view/update/cancel/search/filter, time/venue/capacity/status | PASS (local) | Events APIs/services, admin manage endpoint, confirmation-only cancel; integration tests and browser E2E | Hosted validation |
| §3 Venue Management | Create/manage venues, capacity/location, availability | PASS (local) | Venue CRUD, public reads, authenticated availability, DB capacity constraint; integration test | None local |
| §3 Registration | Register/cancel/status/list/capacity/duplicate prevention | PASS (local) | Registration/tickets services, locks/capacity, duplicate 409, E2E capacity/cancel/reactivate | None local |
| §3 Agentic AI | Understand requests, tool selection, state, multi-step, results | PASS (local) | LangGraph graph, tool allowlist, deterministic explicit-ID path, bounded search→register, 28 guardrails, deterministic eval 66/66, live routing 10/10; hosted-provider retries and Gemini-safe Pydantic schema normalization tested | Live evaluation is small smoke subset; approve production model |
| §3 RAG & Knowledge | Ingest, chunk, embed, vector store, semantic search, answers | PASS (local) / PARTIAL (content) | RAG APIs/providers, pgvector 768-D, citations, insufficient-evidence handling, tests; synthetic local corpus only | Approved production policy corpus + larger groundedness eval |
| §3 Dashboard & Reporting | Dashboard, event/registration/venue pages, AI chat, stats, agent activity | PASS (local) | 22 frontend routes, server-backed APIs, persisted `/admin/agent-activity`, ChatWidget/session, E2E 7/7 | Hosted frontend deployment |
| 7 Database design | Initial tables + agent_sessions/agent_runs/tool_calls/knowledge/audit | PASS (local + Supabase staging) | Models/migrations 0001-0006_observability, pgvector chunks, observability/audit tables, check constraints; Supabase staging migrated and schema verified (pgvector 0.8.2) | Managed backup/restore and access restrictions |
| §9 API requirements | Auth/events/venues/registrations/`POST /api/chat` | PASS (local) | Existing REST endpoints + chat alias; OpenAPI routes; contract tests | Hosted smoke |
| §10-11 Agent architecture/workflow | Controlled tools calling services, state graph, observe/respond | PASS (local) | `agent/graph.py`, `agent/tools.py`, no DB access from LLM; guardrail/unit/integration tests | — |
| §12 RAG architecture | Loader→chunk→embedding→pgvector→search→grounded answer | PASS (local) / PARTIAL (content) | `rag/` pipeline, Ollama embedding, lexical fallback, citation validation; prior live matrix documented | Retrieval recall on paraphrases needs approved corpus evaluation |
| §13 Routing | Business vs RAG vs hybrid | PASS (local) | Deterministic policy/business/hybrid cases, fail-closed conditional/insufficient/provider-failure handling; live hybrid case passed | Broader semantic planner is future work |
| §14 Frontend requirements | Listed pages including `/admin/agent-activity` | PASS (local) | Implemented routes + E2E admin/user workflows; build lists 22 routes | Vercel/hosted config |
| §15 Observability | Request/run ID, user, timestamp, request, intent, tool in/out, latency, errors, final response | PASS (local) | `observability_service`, persistence migration, admin API/UI, redaction tests | Hosted log/metrics/retention backend |
| §16 NFR security/reliability/performance/maintainability/testing | Hardening, error handling, indexes, layering, test suite | PASS (local) with lifecycle risk | Middleware/config guards (production rejects non-HTTPS model/effective embedding endpoints), DB constraints, health/readiness, lint/build/E2E, remote **138 backend** + 66 AI tests; `orjson` advisories remediated via `meteorjson` shim, `pip-audit` clean | Migrate off temporary `meteorjson` fork before 2027-05-31; shared rate limit; hosted load/backup tests |
| §17 Week 1 requirements/architecture | Domain, roles, use cases, architecture/DB/API/agent docs | PASS (local) | `docs/requirements/*`, `docs/architecture/*`, `docs/database/*`, `docs/agent/*`, `docs/rag/*` | — |
| §17 Week 2 backend foundation | FastAPI/Postgres/SQLAlchemy/Alembic/auth/CRUD | PASS (local) | Backend implementation + migrations/tests | Hosted DB |
| §17 Week 3-4 agent/event operations | LLM/tool calling/LangGraph, all event/venue/registration tools, multi-step | PASS (local) | Tools + graph + deterministic/live routing evaluations + guardrails | Production model/provider |
| §17 Week 5-6 RAG + agent/RAG | Policy corpus, embeddings/pgvector, policy tool, routing, hybrid tests | PASS (local) / PARTIAL (content) | RAG implementation + hybrid tests; local Ollama validated | Approved corpus/recall evaluation |
| §17 Week 7 frontend & observability | Login/dashboard/events/registrations/chat; agent/tool/latency/errors | PASS (local) | Frontend routes, persisted observability, admin activity UI, E2E | Hosted frontend |
| 17 Week 8 testing & deployment | Unit/integration/agent/RAG/API/E2E, errors, Docker, deploy | PASS (local + remote CI + Supabase staging E2E) / BLOCKED (hosted app) | Remote CI full backend suite **138 passed** (disposable PG), current unit run 111 passed/27 skipped; E2E 7/7 locally and 7/7 against Supabase staging; AI eval 66/66; Dockerfiles/CI; remote runs 51322771451, 51598840114, and 51614115239 passed (latest includes Docker/pip-audit); Supabase migrated to 0006_observability | Hosted FastAPI/Vercel/model/Turnstile deployment and production acceptance |
| §19-21 MVP/demo/multi-step | Complete natural-language workflow, demo scenario, multi-step bounded | PASS (local) | `docs/FINAL_DEMO_GUIDE.md`; search→register multi-step tests/live pass; hybrid policy/action pass | Live demo needs local models/approved corpus |
| 24 Definition of Done | Secure roles, admin ops, validation, registration, agent tools/multi-step, RAG, dashboard/chat, logging, tests, containerized | PASS (local + Supabase staging) / BLOCKED (hosted app) | All local evidence above; Supabase DB migrated and E2E-validated; remote CI **138 tests** + Docker passed; dependency audit clean; Gemini staging config pinned and retry/schema/HTTPS hardening tested | Hosted app deployment, production Turnstile/model keys, real-widget verification, staging security/load/backup acceptance |

## Traceability notes

- Historical audit matrix: `docs/audits/REQUIREMENTS_TRACEABILITY_MATRIX.md`
  (Phase 0-2 evidence; not updated to final local status).
- AI evidence: `docs/AI_EVALUATION_REPORT.md`,
  `backend/evaluations/dataset.json`, `backend/evaluations/results.json`,
  `backend/evaluations/live_dataset.json`,
  `backend/evaluations/live_results.json`.
- Security evidence: `docs/SECURITY_AUDIT_REPORT.md`,
  `backend/tests/test_guardrails.py`, `backend/tests/test_integration_postgres.py`.
- Deployment evidence/owner checklist: `docs/DEPLOYMENT_GUIDE.md`,
  `docs/REMAINING_BLOCKERS.md`, `render.yaml`, `.github/workflows/validation.yml`,
  `backend/Dockerfile`, `frontend/Dockerfile`; remote CI runs `51322771451`, `51598840114`, and `51614115239`
  passed on `integration/phase6`; latest Docker images built/smoke-tested in CI and locally;
  `backend/vendor/orjson_compat` provides the audited `meteorjson`-backed shim.
- Supabase staging evidence (2026-12-24): migrations `0001`-`0006_observability`
  applied via session pooler, `pgvector 0.8.2` installed, schema/constraints
  verified, 7/7 browser E2E passed via local API/frontend with disposable rows
  removed afterward (0 app rows remained).
- No formal stakeholder acceptance or production sign-off is implied by local
  PASS statuses.
