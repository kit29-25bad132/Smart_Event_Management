# Phase 6 integration and validation report

Date: 2026-12-18. Workspace: `Smart_Event_Management_integration`.

## Integration verdict

**READY FOR MANUAL CHECKPOINT COMMIT**

Code and migration integration are implemented and the local validation suite is
complete. The original merge was committed as `f50a152`; the reviewed closure
improvements in the current worktree remain unstaged for the user's checkpoint.
This verdict is about repository/manual-commit readiness only: security
acceptance remains blocked by four unresolved transitive `orjson` advisories,
and production readiness remains separate and not approved.

## Repository status

- Branch: `integration/phase6`.
- HEAD: `f50a1524bff311060e03ecb83ef2400159318080` (`integration/phase6`).
- This merge is committed; `MERGE_HEAD` is no longer present.
- Merge parents: `625baf309f433120ae2012010f3bd77f9c016cf7` and
  `21f8bffbd4e22ed9aad38dcf22eab93a667734b9`.
- Corrected Phase 6 contributor commit author: Ruchira Shetty,
  `ruchirashetty510@gmail.com`, 2026-12-17.
- The Phase 6 merge commit is preserved. Current closure improvements are
  unstaged and must be reviewed before any follow-up commit.
- The current worktree has no staged files. Unstaged files are
  `docker-compose.yml`, `docs/PHASE6_INTEGRATION_REPORT.md`,
  `frontend/package.json`, `frontend/package-lock.json`,
  `frontend/src/app/events/[id]/page.tsx`, `frontend/src/app/profile/page.tsx`,
  `frontend/src/components/HumanCheck.tsx`, `frontend/src/components/Nav.tsx`,
  `frontend/src/components/QrCode.tsx`, `scripts/dev-up.ps1`, and
  `scripts/health-check.ps1`. Untracked files are
  `frontend/eslint.config.mjs` and `scripts/dev-down.ps1`.
- Baseline ancestor check passed. No changes to main or the Supabase branch.
- No .env file was edited or included in staging commands.
- `git diff --check` and the cached equivalent report no genuine whitespace
  errors; Git's line-ending normalization warnings are informational only.

## Changes and reasons

| Files | Fix / reason |
|---|---|
| `backend/migrations/versions/0003_ollama_768.py` | Replaced the incoming unapplied divergent revision and unsafe cast with a forward additive revision after 0004. |
| `backend/app/models/knowledge.py`, `backend/app/rag/service.py` | Separate retained 1536-D legacy and new nullable 768-D vectors; exclude legacy-only rows from incompatible retrieval; add bounded lexical fallback for paraphrased policy terms; reject common transaction-success claims in policy answers. |
| `backend/scripts/reembed_knowledge.py`, `backend/scripts/validate_phase6_migration.py` | Atomic per-document backfill and safety-gated disposable migration validation. |
| `backend/app/rag/providers.py` | Stop attaching fabricated citations; reject zero/malformed vectors; bound answer/embedding calls; configure local endpoint. |
| `backend/app/core/config.py`, `backend/app/rag/dependencies.py`, `backend/.env.example` | Explicit Ollama endpoint and model timeout configuration; no paid provider or hardcoded real credentials. |
| `backend/app/agent/graph.py` | Policy/business hybrid workflow, fail-closed conditional/insufficient-context handling, policy-versus-cancellation distinction, explicit registration and verified IDs, including deterministic exact-UUID dispatch after policy verification. |
| `backend/app/agent/model.py`, `backend/app/api/agent.py` | Configurable bounded selector timeout; remove duplicate imports and correct cancellation dispatch/formatting. |
| `backend/tests/test_phase6.py`, `backend/tests/test_integration_postgres.py` | New security/migration/provider/hybrid regressions; update old fixed embedding fixture to 768 dimensions without weakening assertions. |
| `backend/pyproject.toml`, `backend/uv.lock` | Upgrade vulnerable pytest 8.4.2 to 9.2.0 and compatible pytest-asyncio 1.5.0; set fixture loop scope. |
| `frontend/src/app/ai-assistant/page.tsx`, `frontend/src/components/ChatWidget.tsx` | Scope stored history by authenticated account and clear floating-widget messages on session changes. |
| `frontend/e2e/app.spec.ts` | Regression for two accounts sharing one browser; existing six tests retained. |
| `frontend/e2e/phase6-live.spec.ts`, `frontend/playwright.live.config.ts`, `frontend/playwright.config.ts` | Separate explicitly run live-model evaluation from deterministic browser regression. |
| `README.md`, `docs/architecture.md`, `docs/rag/rag-specification.md`, `docs/api/ai-api.md`, `docs/phase6-integration.md`, this report | Current architecture, setup, safe migration/backfill, limitations and handoff. |

The incoming merge additionally contains `backend/app/agent/rag_tools.py`,
`backend/app/api/rag.py`, and developer agent/RAG tests, reviewed and retained.

## Database validation

Single head: `0005_ollama_vectors`.

`0001_initial_schema -> 0002_knowledge_rag -> 0003_application_persistence ->
0004_avatar_text -> 0005_ollama_vectors`.

Fresh migration passed on `phase6_fresh_20261218`. Upgrade rehearsal passed on
`phase6_upgrade_20261218`, seeded at 0004 with a user, policy document, chunk and
1536-D vector. The original vector/content survived and the new column began
null. Real Ollama backfill then filled one 768-D vector while retaining all 1536
legacy dimensions. Idempotent backfill is covered by PostgreSQL tests.

Both project database containers are healthy. Read-only inspection of the
existing application database found revision 0004 and zero knowledge documents /
chunks. The existing test database also remains at 0004. Neither was migrated;
all migration and application tests used the two newly created databases.
No existing records, volumes or unrelated containers were deleted. No vector
index previously existed; exact cosine retrieval is preserved.

Live document/query embedding output: 768 dimensions each, equal for identical
text. `nomic-embed-text` was downloaded locally after it was found missing.
See the setup guide for safe backfill and the deliberate no-automatic-downgrade
policy. Production/shared database migration remains unperformed.

## Validation environment and commands

Windows native backend execution is blocked by Application Control for psycopg /
ormsgpack binaries and the Alembic executable. This policy was not changed.
A disposable `python:3.12-slim` container with the repository mounted read-only
ran the Linux dependencies from `uv.lock`. Its venv is `/tmp/phase6-venv`.
The API ran in a separate `smart-event-phase6-api` container on host port 8001.
The frontend ran on port 3001. Database access was limited to the local test
service on 5434. A temporary loopback TCP forwarder inside the validation
container preserved the existing integration-test guard requiring 127.0.0.1:5434.

Bootstrap commands executed from the repository root:

```powershell
docker compose up -d smart-event-postgres-test
docker compose up -d smart-event-postgres-dev
docker pull python:3.12-slim
docker exec smart-event-phase6-validation pip install uv
docker exec -e UV_PROJECT_ENVIRONMENT=/tmp/phase6-venv smart-event-phase6-validation uv sync --locked --extra dev
uv lock --project backend
docker compose exec -T smart-event-postgres-test createdb -U smart_event_test phase6_fresh_20261218
docker compose exec -T smart-event-postgres-test createdb -U smart_event_test phase6_upgrade_20261218
```

Migration commands (the JWT value is a disposable test value, not a real secret):

```powershell
docker exec -e JWT_SECRET_KEY=phase6-disposable-test-secret-not-for-deployment -e DATABASE_URL=postgresql+psycopg://smart_event_test:change-me-test-only@host.docker.internal:5434/phase6_fresh_20261218 smart-event-phase6-validation /tmp/phase6-venv/bin/python scripts/validate_phase6_migration.py
docker exec -e JWT_SECRET_KEY=phase6-disposable-test-secret-not-for-deployment -e DATABASE_URL=postgresql+psycopg://smart_event_test:change-me-test-only@host.docker.internal:5434/phase6_upgrade_20261218 -e PHASE6_UPGRADE=1 smart-event-phase6-validation /tmp/phase6-venv/bin/python scripts/validate_phase6_migration.py
```

Backend regression command:

```powershell
docker exec -e JWT_SECRET_KEY=phase6-disposable-test-secret-not-for-deployment -e TURNSTILE_ENABLED=false -e TEST_DATABASE_URL=postgresql+psycopg://smart_event_test:change-me-test-only@127.0.0.1:5434/phase6_fresh_20261218 smart-event-phase6-validation /tmp/phase6-venv/bin/python -m pytest -q -p no:cacheprovider
```

Frontend commands executed in `frontend`:

```powershell
npm run typecheck
npm run build
npm run lint
npm audit --offline --json
npm run start -- --port 3001
$env:E2E_FRONTEND_URL='http://localhost:3001'
$env:E2E_ADMIN_EMAIL='phase6-admin@integration.example.com'
$env:E2E_ADMIN_PASSWORD='Phase6BrowserPass123!'
npx playwright test
npx playwright test --config playwright.live.config.ts
```

The account/password above exist only in the isolated disposable database.
The live API temporarily used `qwen2.5:latest`, Ollama's chat-completions endpoint,
`nomic-embed-text`, and TURNSTILE_ENABLED=false. Existing local model settings
remain blank, and the local JWT placeholder remains invalid. The test account
must never be provisioned in production.

Backend dependency audit commands:

```powershell
docker exec smart-event-phase6-validation uv pip install --python /tmp/phase6-venv/bin/python pip-audit
docker exec smart-event-phase6-validation /tmp/phase6-venv/bin/pip-audit
```

## Test results

| Check | Final result |
|---|---|
| Backend focused pytest after retrieval/remediation | **56 passed, 0 failed**; one Alembic configuration deprecation warning. |
| Refreshed full backend suite on new isolated database | **85 passed, 0 failed, 0 skipped**; one Alembic configuration deprecation warning. |
| Fresh migration / populated 0004 upgrade | **2 passed, 0 failed**. |
| Real Ollama dimensions / retained-vector backfill | **Passed**: 768-D document/query output; legacy 1536-D vector retained. |
| Frontend type checking | Passed. |
| Frontend production build | Passed (23 generated pages). |
| Refreshed account-history Playwright regression | **7 passed, 0 failed, 0 skipped**. |
| Live-model Playwright evaluation | 5 passed, 1 failed: discovery, policy, hybrid search, cancellation guardrail and out-of-domain handling passed; explicit policy-plus-registration exposed a model refusal and did not write. |
| Frontend lint | **Passed** with the new minimal ESLint 9 flat configuration; no errors or warnings. |
| npm audit --offline --json | **0 vulnerabilities** (local cache only; not a fresh online audit). |
| pip-audit | **4 vulnerabilities in orjson 3.13.0**, no listed fixes; pytest advisory resolved. |
| Clean frontend install | `npm ci --offline --ignore-scripts` completed: 238 packages added, 0 audit vulnerabilities. |
| Dependency consistency | `uv lock --project backend --check`, `pip check`, and npm lockfile install passed. |
| API restart persistence | Passed: user/registration/ticket/chunk counts **23/7/7/1** before and after restart. |
| Real provider outage / missing model | **2 passed**: controlled RagProviderError / ModelUnavailable. |
| Cloudflare siteverify with documented test secret | Passed; real HTTP call, not production credentials. |

The previous retrieval misses were caused by cosine-threshold filtering on a
single large synthetic chunk: the cancellation and attendance wording had low
vector similarity despite overlapping policy terms. The document had been
ingested successfully, vectors were 768-dimensional, and the query/document
provider matched. The fix adds a small lexical-overlap score and only admits a
chunk below the vector threshold when lexical overlap reaches 0.15; it does not
increase top-k or hardcode policy text. A focused regression now covers the
paraphrased cancellation case. A fresh live recheck passed against PostgreSQL.
Document `4e41ca56-40ae-49a8-8d4b-8f8555dd9352`, source `phase6-final-live`,
version 1, chunk 0 returned validated citations for cancellation and attendance
paraphrases. Unsupported refund and injection-shaped questions did not produce
invented policy facts; explicit insufficiency claims are normalized to the
standard insufficient-evidence response.

The selector's original 15-second timeout was confirmed as ReadTimeout. The
bounded configurable 60-second default subsequently passed five live browser
scenarios (discovery, cited registration policy, hybrid policy/search, denied
admin cancellation, out-of-domain refusal). The first six-scenario run had 5 passed / 1 failed: a model-transcribed event
UUID did not match the explicit user UUID, and the registration guard correctly
refused it. Exact explicit UUID dispatch was then made deterministic, with an
ordering regression ensuring policy retrieval still happens before the write.
The final live hybrid check used event `9144f49f-22b8-4ad4-bc84-1a006d491ec1`;
policy retrieval completed first, the business tool registered the authenticated
user, PostgreSQL showed `ACTIVE` through `/api/registrations/me`, and a second
registration returned HTTP 409 `Already registered`. A contradictory model
refusal was removed from the final response after the confirmed transaction
result. Assertions were not relaxed to accept timeouts or missing transactions.

Cloudflare check command:

```powershell
docker exec -e TURNSTILE_ENABLED=true -e TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA smart-event-phase6-api /tmp/phase6-venv/bin/python -c "from app.core.turnstile import verify_turnstile; verify_turnstile('1x00000000000000000000AA'); print('PASS: live Cloudflare test-secret verification')"
```

The key is Cloudflare's public testing key, not a secret credential. See
[Cloudflare testing documentation](https://developers.cloudflare.com/turnstile/troubleshooting/testing/).
Production-domain/challenge verification remains untested.

Earlier runs are not omitted: native pytest first had 4 collection errors due
to JWT configuration, then 2 collection errors due to blocked native binaries.
The Linux non-database run had 54 passed / 18 skipped. The first full database
run had 71 passed / 1 failed because a Phase 5 fixture still returned 1536-D
vectors. Updating that fixture to the actual 768-D provider contract produced
72 passed; additional guardrail/backfill tests produced 76 passed; injection-boundary, hybrid-registration and transaction-claim tests produced 80 passed; explicit-ID dispatch and policy-before-write ordering tests produced 82 passed.

Initial browser runs had 3 failed / 3 skipped while services/admin credentials
were absent, and 6 failed with the wrong CORS origin. Using the configured
localhost origin and isolated admin produced 6 passed, then 7 passed with the
new account-history regression. An initial combined live-model browser test
failed on event discovery; it was split into five independent tests so later
workflows also execute. A command accidentally run at the repository root used
a different npx Playwright and failed before test discovery; all reported valid
runs use the frontend's installed Playwright. npm typecheck/build commands also
failed when accidentally invoked at root and were rerun correctly in frontend.

## Live RAG evaluation

A synthetic policy document was uploaded only to the isolated database. It is
not approved production knowledge. Ingestion returned HTTP 201.

| Question | Observed live result |
|---|---|
| Registration policy | Correct cited answer requiring registration before attendance. |
| Cancellation policy | Insufficient evidence despite supporting fixture text: relevance/recall gap. |
| Venue policy | Correct cited answer prohibiting food in the auditorium. |
| Attendance policy | Insufficient evidence despite supporting fixture text: relevance/recall gap. |
| Event policy | Correct cited organizer/schedule answer. |
| Unsupported refund amount | Insufficient evidence; no invented amount. |
| Out-of-domain football question | No tool selected; request not answered with invented facts. |
| Combined policy and event discovery | Policy answer succeeded; business selector timed out during the initial run. |

The completed eight-question API matrix returned HTTP 200 for all eight but only
three of five supported policy questions produced substantive answers. This is
not a passing retrieval-quality evaluation. Citation checks alone do not prove
semantic groundedness. Initial client timeout at 45 seconds was recorded; the
matrix used a 120-second client timeout afterward. Provider unavailability and
missing-model calls separately produced RagProviderError and ModelUnavailable.

## Security and limitations

Deterministic tests cover authentication, admin-only tools/uploads, ownership,
confirmation, capacity/concurrent registration, duplicate prevention, JWT/session
failure, invented registration IDs, citation rejection, malformed vectors and
fail-closed hybrid actions. Services remain authoritative for database writes;
no retrieved text is sent to the business selector. Browser error simulation
checks truthful failures, not successful live provider calls. Two-account
history isolation passed through the real UI.

Prompt-injection containment is structurally tested, but no claim is made of
complete adversarial natural-language safety or full abusive-request coverage.
Conditional routing is conservative English keyword matching. Approved policy
corpus evaluation, prompt-injection/red-team coverage, production Turnstile,
production deployment and shared-database rollout remain unverified.

The final backend audit reports four unfixed advisories in transitive
`orjson==3.13.0`: PYSEC-2026-4403, -4404, -4405, -4406. No fix versions were
listed. The earlier pytest advisory was removed by the dev dependency upgrade.
Sources: [orjson advisory](https://osv.dev/vulnerability/PYSEC-2026-4404),
[pytest advisory](https://osv.dev/vulnerability/PYSEC-2026-1845).
No advisories were ignored and no audit assertions were weakened.

The audit identifies `orjson` as a transitive dependency of the LangGraph/
Pydantic serialization stack; it is not listed directly in `backend/pyproject.toml`.
PyPI reports 3.13.0 as the latest available release, and pip-audit reports no
patched version for any of the four advisories. The affected functionality is
the native `orjson.dumps` serializer; this application does not call `orjson`
directly, but framework serialization can reach the package. Removing it would
break the locked framework dependency graph, and replacing it would require a
framework-level compatibility change. Residual mitigation is to keep all
untrusted values schema-validated, avoid direct orjson use, monitor for a fixed
release, and reassess before production deployment. This remains a human
security-risk acceptance decision. This does not block local functional
readiness or this manual checkpoint, but it does block security acceptance and
production approval. LangGraph, LangChain and the existing agent/RAG behavior
remain preserved; no dependency override or redesign was introduced.

The full refreshed run used a new empty `phase6_acceptance_20261218` database,
avoiding contamination from earlier synthetic live fixtures. `pip check` passed.
`uv tree --invert --package orjson` shows that orjson is transitive through
`langgraph-sdk` and `langsmith`/`langchain-core`; it is not a direct project
dependency. PyPI exposes no release newer than 3.13.0 in this environment, and
pip-audit reports no fix version for any advisory. ESLint 9, the TypeScript ESLint
parser/plugin, a flat configuration, and the `npm run lint` script are now
installed from the trusted npm cache and validated with zero errors or warnings.

Two reusable, non-destructive PowerShell helpers were added:
`scripts/dev-up.ps1` starts project databases and optionally migrates, while
`scripts/dev-down.ps1` stops only project databases without removing volumes.
`scripts/health-check.ps1` checks PostgreSQL, required Ollama models, backend
and frontend endpoints. They contain no machine-specific paths or secrets.
`dev-up` and `dev-down` address only the two project PostgreSQL services; they
do not stop unrelated containers or application processes. Compose now binds
both database ports to `127.0.0.1`, and the project containers were recreated
with volumes preserved so runtime listeners match. The documented API,
frontend, Ollama and health-check endpoints use loopback addresses.

The supported backend runtime is Python 3.12 in the Docker/uv validation
environment. The host currently reports Python 3.14.0, while native execution
of the repository virtual environment remains blocked by Windows Application
Control (error 4551); native Windows execution requires an administrator-
approved policy exception. Docker is the supported local backend workflow until
that exception exists. Node 24.13.1 and npm 11.8.0 are installed locally.

The final frontend closure run after clean installation passed `npm run lint`,
`npm run typecheck`, `npm run build`, and `npm audit --offline --json` with zero
errors, zero lint warnings, and zero npm vulnerabilities. This is an offline
audit against the local npm cache, not a fresh online registry security audit;
the online registry was unavailable during review, so no fresh online audit is
claimed. The project-specific
health script was executed successfully: both PostgreSQL services were healthy,
pg_isready accepted connections, and both required Ollama models were present;
backend/frontend were correctly reported as not running when no application
processes were active.

## Manual Git handoff

The original Phase 6 merge is already committed as `f50a152` by the user. The
commands below are for reviewing and manually committing only the new closure
improvements; the agent did not execute them. They intentionally do not stage
the already-committed Phase 6 implementation a second time.

```powershell
git status --short
git diff --cached
git diff
git rev-parse HEAD
git merge-base --is-ancestor 21f8bffbd4e22ed9aad38dcf22eab93a667734b9 HEAD
git add -- docker-compose.yml docs/PHASE6_INTEGRATION_REPORT.md frontend/package.json frontend/package-lock.json frontend/eslint.config.mjs frontend/src/app/events/[id]/page.tsx frontend/src/app/profile/page.tsx frontend/src/components/HumanCheck.tsx frontend/src/components/Nav.tsx frontend/src/components/QrCode.tsx scripts/dev-up.ps1 scripts/dev-down.ps1 scripts/health-check.ps1
git diff --cached --check
git diff --cached --stat
git commit -m "chore: standardize local development tooling"
```

The original incoming paths are already part of the committed merge. This
checkpoint commit retains Ruchira's corrected commit as an ancestor. Do not
restart the merge or replace it with a squash.

Suggested PR title: **Integrate Phase 6 agent and RAG with retained legacy vectors**.

Suggested PR description:

> Connect policy retrieval to the authenticated event assistant and bounded
> policy/business workflows. Preserve legacy knowledge vectors with an additive
> migration after 0004, provide atomic re-embedding, reject fabricated citations
> and invented registration IDs, and isolate browser chat history by account.
>
> See docs/PHASE6_INTEGRATION_REPORT.md for exact regression/migration/live
> evaluation evidence. Security acceptance remains blocked on four unpatched
> orjson advisories, while production configuration and approved deployment are
> still separate follow-up work. Preserve the original Phase 6 commit and review
> the closure files before completing the checkpoint commit.


## Environment handoff

The two project PostgreSQL services were started and remain healthy. The
application database and original test database remain at 0004. Disposable
`phase6_fresh_20261218` and `phase6_upgrade_20261218` retain validation data for
review; no automatic database deletion was performed. Ollama is running and
`nomic-embed-text` was downloaded (about 274 MB). Existing chat models were used.
The Linux validation and API containers are task-specific. The API on 8001 points
to the disposable database, not the application database. Frontend on 3001 is a
local production build. Stop these task processes after review if desired:

```powershell
docker stop smart-event-phase6-api smart-event-phase6-validation
# Stop the frontend process from its terminal with Ctrl+C.
```

No Docker volume removal or unrelated-container operations were performed.
Temporary Python environment archives in the OS temp directory were used for
container transfer; these are not repository artifacts. The report and staging
list contain no real local credentials. Windows native execution remains blocked
by Application Control; use an approved runtime or the reviewed Linux setup.
