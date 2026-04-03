# Jarbis

Jarbis is a local-first personal assistant platform with a clean Next.js dashboard and a small service layer that can grow into richer agents and integrations over time.

## Modules

- Ask: chat page that sends messages through the app’s Ollama-backed `/api/chat` route.
- Home: calmer control center organized around intent-first actions, a Focus today view, assistant suggestions, an Ollama-backed brief, and a persisted Focus Mode that can reduce the app to today’s work.
- Calendar: month, week, and day planning view that brings together meals, prep sessions, backend-created events, and all accessible Google calendars with persisted per-calendar and per-source filtering, named filter presets, and backend-owned event routing.
- Tasks: mobile-first task capture with a default Quick Task lane, a secondary Project lane, Inbox/Next/Scheduled workflow, reminder fields, in-app reminder surfacing, web-push scaffolding, filtering, sorting, and Ollama-backed Eisenhower classification.
- Recipes: recipe library, search, CRUD editor, and compatibility with the existing image-ingestion review flow.
- Meal Plan: flexible dated meal planner linked to recipes, prep sessions, and the in-app Calendar view.
- Grocery: grouped grocery list with category, quantity, source, notes, and recipe links.
- Money: money events with recurrence, account, category, notes, validation status, YNAB-safe rules, and a multi-calendar Google Calendar sync model for planned spending, posted transactions, scheduled transactions, and category targets.
- CFO: household planning cockpit for accounts, sync-aware finance data, monthly cashflow foundations, recurring income and expenses, advanced scenarios, forecasting, and financial goals.
- Streaming: watchlist, continue watching, watched history, recommendations, discover, and release tracking.
- Settings: general preferences, agents, storage, and integration cards for OpenAI, Ollama, Gmail, Google Calendar, YNAB, Plaid, Home Assistant, TMDB / Watchmode / OMDb, and PocketBase.

## Architecture Notes

- Frontend: `ui/src/app` uses route-based pages for each MVP module instead of routing everything through a single prototype component.
- Shared layout: `ui/src/components/app/app-shell.tsx` now provides grouped navigation, a persistent assistant command bar, a global create action, a one-handed mobile bottom nav, and a persisted Focus Mode toggle that defaults on for first-time mobile use.
- Types: `ui/src/lib/types.ts` defines the main app contracts for tasks, recipes, meal plans, grocery items, money events, and integrations.
- CFO models: `ui/src/lib/types.ts` now also defines `FinancialAccount`, `CFOAssumptions`, `CFOScenario`, `CFOProjectionRow`, `FinancialGoal`, `FinancialPlanningEvent`, recurring cashflow items, contribution-routing mappings, withdrawal plans, house-purchase and crypto scenario plans, transaction summaries, contribution plans, household events, source metadata, reconciliation statuses, sync jobs, planning insights, and decision-comparison contracts.
- Streaming models: `ui/src/lib/types.ts` also defines `StreamingTitle`, `StreamingWatchProgress`, `StreamingPreference`, `StreamingRecommendation`, `StreamingProvider`, `StreamingReleaseItem`, and the `StreamingDashboard` response shape.
- CFO logic: `ui/src/lib/cfo.ts` contains the pure planning math, normalization helpers, default scenario templates, event-driven scenario engine, recurring household cashflow modeling, contribution routing, retirement withdrawal handling, house and crypto modeling, import-aware account normalization, and snapshot/projection builders used by both the UI and server code.
- CFO service: `ui/src/lib/server/cfo.ts` handles reading and writing the persisted CFO document through the shared persistence adapter.
- CFO sync foundation: `ui/src/lib/server/cfo-sync.ts` provides the import-ready service boundary for YNAB, Plaid, and CSV import, plus the provider-facing contracts that can later attach live fetch/reconciliation logic without changing the CFO document shape.
- Streaming logic: `ui/src/lib/streaming.ts` contains watch-state normalization, local recommendation scoring, a curated discover catalog, release helpers, and shared dashboard builders used by both the UI and server code.
- Streaming service: `ui/src/lib/server/streaming.ts` handles persistence, provider-readiness state, dashboard assembly, and future integration boundaries for TMDB, Watchmode, and OMDb.
- Calendar service: `ui/src/lib/server/calendar.ts` centralizes calendar routing, local event persistence, connected-calendar loading, calendar/source filter persistence, named filter presets, filtered event fetching, optional Google Calendar bridge calls, assistant action parsing, and calendar view assembly.
- Persistence adapter: `ui/src/lib/server/persistence.ts` centralizes runtime paths, storage-driver selection, and document reads/writes behind one backend interface.
- Ollama service layer: `ui/src/lib/server/ollama.ts` centralizes local model calls, chat/generate helpers, and connection testing for the Next.js app.
- Builder provider layer: `ui/src/lib/server/builder-provider.ts` holds the lightweight Builder Agent provider interface, deterministic default provider, and the future plug-in point for Ollama, hosted APIs, or smaller specialized local models.
- Dashboard brief layer: `ui/src/lib/server/dashboard-brief.ts` builds the home-screen brief and safely falls back when Ollama is unavailable.
- Configuration layer: `ui/src/lib/server/config.ts` resolves saved integration settings and runtime fallbacks for Ollama and future backend configuration.
- Feature flag layer: `ui/src/lib/server/feature-flags.ts` resolves lightweight rollout flags from local JSON or PocketBase storage and applies optional `JARBIS_FEATURE_FLAG_*` env overrides.
- Agent mode definitions: `ui/src/lib/agent-mode-definitions.ts` provides shared domain templates for the orchestrator, Builder, and future UI/settings surfaces.
- Orchestrator layer: `ui/src/lib/server/orchestrator.ts` provides a lightweight typed request router that can classify messages into Builder and domain-agent modes without introducing a full execution platform yet.
- Repo inspector: `ui/src/lib/server/repo-inspector.ts` provides a fast filesystem-heuristic architecture summary that the Builder Agent can reuse before proposing changes.
- Server data layer: `ui/src/lib/server/store.ts` now acts as the domain service layer on top of the shared persistence adapter.
- API layer: `ui/src/app/api/*` exposes consistent CRUD-style routes for tasks, recipes, meal plan, grocery, money events, settings, and integration testing.
- Persistence: `ui/src/lib/server/persistence.ts` now supports both local JSON documents and durable PocketBase-backed documents behind the same adapter, so routes and domain services do not need to know which backend is active.
- Money sync service: `services/money_calendar_sync.py` manages the Google Calendar <-> YNAB ownership model, persistent cross-links, sync jobs, dedupe rules, transaction output calendars, and generated target reminder events.
- Money calendar service: `ui/src/lib/server/money-calendar.ts` reads the sync store, runs YNAB output sync jobs on demand, parses generated calendar events, and exposes filterable YNAB transaction data to the app.

## What Is Fully Working Now

- A calmer app shell with grouped desktop navigation, a persistent assistant command bar, a global create action, and a mobile bottom nav for Home, Tasks, Calendar, Money, and More.
- Focus Mode / Today Mode can be toggled on and off, persists across reloads, defaults on for first-time mobile use, and trims Home plus Tasks down to today’s work when enabled.
- Typed CRUD flows for tasks, recipes, grocery items, money events, and meal-plan updates.
- Tasks now support very fast Quick Task capture, a secondary Project flow, reminder-first sections for Today, Upcoming, Overdue, Inbox, Next, and Needs Attention, and shell-driven quick entry from elsewhere in the app.
- Calendar module with month, week, and day views, selected-date planning, assistant-created events, and immediate refresh after event creation.
- Settings and integrations foundation with persisted config fields, save flow, and integration test hooks.
- Local seed data for tasks, money events, and settings.
- Existing recipe approval and upload APIs still work, now with the same store layer behind approvals.
- Meal planning now supports dated meals and prep sessions instead of only a fixed five-day dinner grid, while still preserving a next-five-dinners view.
- Ollama-backed Eisenhower matrix endpoint remains available and can update persisted task priorities.
- The main home page now uses an Ollama-backed dashboard brief and falls back safely if Ollama is unavailable.
- The main chat page now sends messages through the Next.js app’s Ollama-backed `/api/chat` route instead of a hardcoded external backend URL.
- Dashboard brief and Ollama-powered routes resolve configuration through the saved settings layer and fall back safely if Ollama is unavailable.
- CFO module includes persisted accounts, assumptions, advanced scenarios, recurring household cashflow items, contribution-routing rules, retirement withdrawal modeling, transaction summaries, category rollups, allocation analysis, contribution planning, sync/reconciliation metadata, sync job history, advisor-style planning insights, and a transparent 10-30 year projection engine.
- Streaming module includes persisted watchlist, continue-watching progress, watched history, manual add/edit flows, move-between-status actions, search/filter/sort controls, recommendation signals based on saved preferences and watched history, a curated discover list, upcoming releases, and future-ready TMDB / Watchmode / OMDb boundaries.

## What Is Scaffolded Or Mocked

- Most third-party integrations are configuration-ready but not fully authenticated yet.
- PocketBase is now wired through the shared persistence interface, and builder-management schema support now lives in `pocketbase/migrations/`, but you still need a reachable PocketBase instance before you switch `JARBIS_STORAGE_DRIVER` to `pocketbase`.
- The maintained UI lives in `/ui`; the old separate `jarbis-ui` checkout is no longer part of the main dev workflow.
- The recipe OCR pipeline still depends on local Python processing and human review for noisy scans.
- The money module intentionally does not write back to YNAB by default.
- Google Calendar integration uses a lightweight Python bridge and local fallback events today; it is not a full browser-authenticated sync flow yet.
- The Streaming discovery and release sections currently use a structured local catalog through a replaceable service layer rather than live TMDB / Watchmode / OMDb calls.

## Local Data Files

- `data/recipes.json`
- `data/meal_plan.json`
- `data/calendar.json`
- `data/grocery_list.json`
- `data/tasks.json`
- `data/money_events.json`
- `data/money_calendar_sync.json`
- `data/cfo.json`
- `data/streaming.json`
- `data/settings.json`
- `data/feature_flags.json`
- `data/builder_requests.json`
- `data/build_plans.json`
- `data/builder_run_summaries.json`
- `data/agent_memory.json`
- `data/backups/`

## PocketBase Persistence

Jarbis now supports two persistence drivers behind the same server-side storage interface:

- `JARBIS_STORAGE_DRIVER=json`
- `JARBIS_STORAGE_DRIVER=pocketbase`

When `JARBIS_STORAGE_DRIVER=pocketbase` and `POCKETBASE_URL` is set, Jarbis persists:

- tasks and projects
- reminders and reminder metadata
- push subscriptions
- settings
- calendar state
- meal plan, grocery, money, streaming, and CFO documents
- builder-management data through dedicated collections such as prompts, build requests, build plans, agent run summaries, feature flags, and integration registry records

If PocketBase is enabled and a document is missing there, Jarbis reads the existing JSON document and writes that same payload into PocketBase on first access. That keeps migration additive and avoids breaking current local data.

Suggested local PocketBase flow:

1. Put the PocketBase binary at `pocketbase/pocketbase`.
2. Start PocketBase locally:
   ```bash
   ./pocketbase/pocketbase serve --dir ./pocketbase/pb_data
   ```
3. Apply or mirror the collections defined under `pocketbase/migrations/`.
   - existing shared-document collection: `jarbis_documents`
   - builder-management collections: `agent_prompts`, `build_requests`, `build_plans`, `agent_run_summaries`, `feature_flags`, `integration_registry`
4. At minimum, make sure the shared `jarbis_documents` collection contains:
   - `key` as text, required, unique
   - `data` as JSON
5. Make sure the Jarbis server can read and write those collections.
   - simplest local dev path: allow list/view/create/update/delete API access on `jarbis_documents`
   - do the same for the builder-management collections if the Jarbis server is accessing PocketBase without an auth layer
   - production follow-up: put PocketBase behind a trusted network or add authenticated server access before exposing it broadly
6. Set:
   ```bash
   JARBIS_STORAGE_DRIVER=pocketbase
   POCKETBASE_URL=http://127.0.0.1:8090
   POCKETBASE_DOCUMENTS_COLLECTION=jarbis_documents
   POCKETBASE_AGENT_PROMPTS_COLLECTION=agent_prompts
   POCKETBASE_BUILD_REQUESTS_COLLECTION=build_requests
   POCKETBASE_BUILD_PLANS_COLLECTION=build_plans
   POCKETBASE_AGENT_RUN_SUMMARIES_COLLECTION=agent_run_summaries
   POCKETBASE_FEATURE_FLAGS_COLLECTION=feature_flags
   POCKETBASE_INTEGRATION_REGISTRY_COLLECTION=integration_registry
   ```
7. Restart the Next.js app.

Builder artifact storage now follows these practical rules:

- `build_requests`
  - stores the durable feature request, request metadata, and normalized planner input
- `build_plans`
  - stores the current implementation-ready plan for a request
  - stores denormalized query fields such as `request_title`, `domain`, and an `artifacts` bundle
  - stores generated Codex prompt, QA checklist, and docs notes inside both the plan payload and the normalized artifact bundle
- `agent_run_summaries`
  - stores each plan-generation run as a lightweight timeline record tied to both `build_request_id` and `build_plan_id`
  - stores provider, model, changed areas, and outstanding work so future agents can answer “what changed recently?” without reparsing full plans

Useful retrieval paths for future agents:

- `ui/src/lib/server/builder-store.ts`
  - `listStoredBuildRequests()`
  - `listStoredBuildPlans()`
  - `listStoredBuilderRunSummaries()`
- `ui/src/lib/server/builder-memory.ts`
  - `queryStoredBuildPlans({ domain, search, limit })`
  - `listPendingBuildRequests()`
  - `getBuilderKnowledgeSnapshot(limit)`

How data flows now:

- API routes call domain helpers in `ui/src/lib/server/store.ts`
- store helpers call the shared persistence adapter
- the adapter reads/writes either JSON files or PocketBase records
- the rest of the app keeps using the same task/settings/push/calendar flows

## Feature Flags

Jarbis now includes a lightweight feature-flag layer for staged rollout of Builder-driven features.

- Storage:
  - local JSON fallback: `data/feature_flags.json`
  - PocketBase collection: `feature_flags`
- Runtime helpers:
  - `ui/src/lib/server/feature-flags.ts`
  - `ui/src/lib/server/feature-flag-store.ts`
- API route:
  - `GET /api/feature-flags`
  - `PUT /api/feature-flags`
- Current example flag:
  - `builder_plan_generation`
  - `builder_obsidian_export`

Resolution order:

1. `JARBIS_FEATURE_FLAG_<KEY>` environment variable when present.
2. Stored value from PocketBase or local JSON.
3. Code default from `FEATURE_FLAG_DEFINITIONS`.

Example environment override:

```bash
JARBIS_FEATURE_FLAG_BUILDER_PLAN_GENERATION=false
JARBIS_FEATURE_FLAG_BUILDER_OBSIDIAN_EXPORT=false
```

How to add a new flag:

1. Register it in `FEATURE_FLAG_DEFINITIONS` inside `ui/src/lib/server/feature-flags.ts`.
2. Wrap the target route, service, or page path with `isFeatureEnabled(...)` or `assertFeatureEnabled(...)`.
3. Add a safe disabled-path fallback in the UI or API instead of failing silently.
4. If you want runtime control, let the existing Settings page surface manage the flag through `/api/feature-flags`.

## Builder Providers

The Builder Agent now has a small provider abstraction so planning can later move between deterministic templates, Ollama/local models, and hosted APIs without changing routes or stored plan shapes.

- Shared provider interface: `ui/src/lib/server/builder-provider.ts`
- Current default provider: deterministic template provider
- Provider config resolver: `ui/src/lib/server/config.ts`
- Current Builder service integration: `ui/src/lib/server/builder.ts`

Resolution order today:

1. Explicit provider passed into `generateBuilderPlan(...)`.
2. `JARBIS_BUILDER_PROVIDER` env override when set.
3. Existing saved integration readiness, preferring OpenAI first and Ollama second.
4. Deterministic provider by default.

Current supported env hooks:

```bash
JARBIS_BUILDER_PROVIDER=deterministic
JARBIS_BUILDER_PROVIDER_FALLBACK=deterministic
```

Planned future plug-in path:

1. Implement a `BuilderPlanProvider` for Ollama, OpenAI, or a smaller local model inside `ui/src/lib/server/builder-provider.ts` or a sibling module.
2. Register it through the provider registry passed into `generateBuilderPlan(...)`.
3. Keep the existing Builder routes, storage contracts, UI, QA generator, and docs generator unchanged.

## Builder Execution Agent

Jarbis now includes a first-pass Execution Agent for stored Builder plans.

- Execution service: `ui/src/lib/server/execution-agent.ts`
- Execution provider contract: `ui/src/lib/server/execution-provider.ts`
- Execution route: `POST /api/builder/requests/[id]/execute`
- Builder UI action: `/builder`

Current behavior:

- loads the stored build plan for a request
- extracts the stored Codex prompt
- runs a coding model through the local `codex` CLI by default
- writes changes into the repo working tree
- compares `git status` before and after the run to report changed files
- never auto-commits; commit review stays manual

Supported environment variables:

```bash
JARBIS_EXECUTION_PROVIDER=codex_cli
JARBIS_EXECUTION_MODEL=gpt-5-codex
JARBIS_CODEX_CLI_PATH=codex
JARBIS_FEATURE_FLAG_BUILDER_EXECUTION_AGENT=true
```

The same execution model and binary path can also be configured through the `Codex CLI` integration on the Settings page.

Current provider selection order:

1. explicit provider passed into `executeStoredPlanForRequest(...)`
2. `JARBIS_EXECUTION_PROVIDER` env override when set
3. saved `Codex CLI` integration fields from Settings
4. local `codex_cli` provider by default

Future plug-in point:

- add sibling execution providers in `ui/src/lib/server/execution-provider.ts`
- keep the route, Builder UI, and changed-file reporting unchanged
- TODO hooks are already in place for Ollama and hosted API execution providers

## Local Backup Layer

Jarbis now creates local recoverable backups before destructive writes on the main Builder and JSON persistence paths.

- Shared backup helper: `ui/src/lib/server/backup.ts`
- Backup listing route: `GET /api/backups`
- File restore route: `POST /api/backups/restore`

Current coverage:

- shared JSON document writes through `ui/src/lib/server/persistence.ts`
- Builder request / plan / run-summary writes in `ui/src/lib/server/builder-store.ts`
- feature-flag storage in `ui/src/lib/server/feature-flag-store.ts`
- Obsidian note writes routed through the shared file helper in `ui/src/lib/server/obsidian.ts`
- Execution Agent preflight workspace snapshots in `ui/src/lib/server/execution-agent.ts`

Backup storage layout:

- file backups: `data/backups/files/YYYY-MM-DD/...`
- Builder and config record snapshots: `data/backups/records/<scope>/<recordId>/...`
- execution workspace snapshots: `data/backups/execution_workspace/YYYY-MM-DD/<timestamp-id>/...`

Each backup captures metadata when practical:

- original path or record id
- backup timestamp
- actor / subsystem
- reason for change
- content type
- checksum

Restore behavior in this pass:

- file-backed backups can be restored through `POST /api/backups/restore`
- Builder record snapshots for `builder_requests`, `build_plans`, and `agent_run_summaries` can be restored through `POST /api/backups/restore`
- execution workspace snapshots are intended for manual comparison and a future rollback workflow

Example backup queries:

```bash
curl -s "http://127.0.0.1:3000/api/backups?recordScope=build_plans&recordId=build_plan_123"
curl -s "http://127.0.0.1:3000/api/backups?originalPath=/Users/you/jarbis/data/settings.json"
```

Future write-path guidance:

- route repo-managed file updates through `writeFileWithBackup(...)`
- snapshot current state before overwriting files or aggregate JSON collections
- create a workspace backup before Execution Agent style repo edits

## Builder Rollback

Builder rollback now sits on top of the local backup layer.

- rollback service: `ui/src/lib/server/rollback.ts`
- backup metadata route: `GET /api/backups`
- explicit restore route: `POST /api/backups/restore`
- Builder rollback UI: `/builder`

Current rollback coverage:

- stored Builder requests
- stored Builder plans, including exported Obsidian note references held on the plan artifact payload
- stored Builder run summaries
- file-backed JSON document backups created through the shared write helper

Current limitations:

- PocketBase restores currently assume the target Builder record still exists; recreating deleted PocketBase Builder records with their original ids is not implemented yet
- execution workspace snapshots are created before Execution Agent runs, but automatic workspace rollback is still future work
- non-Builder record snapshot restore is not implemented yet

Builder hardening notes:

- Copyable Builder artifacts live in the Builder UI at `/builder`, and the page now gives explicit copied-state feedback for prompts and implementation notes.
- Builder storage/query helpers live in `ui/src/lib/server/builder-store.ts` and `ui/src/lib/server/builder-memory.ts`.
- Current verification for Builder changes is `npm run lint` plus `npm run build` inside `ui/`; this repo does not yet have a dedicated TypeScript test runner for the Next.js Builder modules.

## Named Agent Registry

Jarbis now has a lightweight named-agent registry so internal system names stay stable while logs and user-facing workflow labels use display names.

- Registry: `ui/src/lib/agent-registry.ts`
- Orchestrator integration: `ui/src/lib/server/orchestrator.ts`

Current named agents:

- `jarbis_core` → `Jarbis`
- `comms_agent` → `Hedwig`
- `calendar_agent` → `Pam`
- `task_agent` → `Alfred`
- `finance_agent` → `Oscar`
- `homeops_agent` → `Bob`
- `provisioning_agent` → `ChefBoyarbis`
- `groundskeeper_agent` → `Neville`
- `leisure_agent` → `Kelly`
- `memory_agent` → `Creed`
- `guardian_agent` → `Batman`

The registry centralizes:

- system name
- display name
- domain
- responsibilities
- allowed tools
- handoff targets

## Inbound Email To Task Flow

Jarbis now includes a local-first inbound email pipeline built around the named agents.

- Processing service: `ui/src/lib/server/email-pipeline.ts`
- API route: `POST /api/email/process`
- Stored records route: `GET /api/email/process`
- Sample payload: `ui/src/lib/email-fixtures.ts`

Current flow:

1. `Jarbis` orchestrates the inbound email workflow.
2. `Hedwig` parses HTML-first email content into structured fields and action signals.
3. `Alfred` creates an action item or review task through the existing task store.
4. `Pam` creates reminder or calendar drafts when a clear date exists.
5. `Creed` persists the raw email, parsed output, created artifacts, and agent decisions into `agent_memory`.
6. `Batman` flags low-confidence or approval-gated actions instead of letting unsafe auto-actions pass silently.

Feature flag:

```bash
JARBIS_FEATURE_FLAG_EMAIL_TASK_PIPELINE=true
```

Notes and limitations:

- reminder and calendar outputs are drafts; the current pass does not auto-write a final external calendar event from inbound email
- outbound replies are never sent automatically
- the new `open`, `waiting`, and `canceled` task statuses are supported for the pipeline without replacing the older `next` and `scheduled` task states used elsewhere in the app

## Obsidian Knowledge Layer

Jarbis can now export Builder plans into a local Obsidian vault without any cloud API or Obsidian plugin dependency.

- Shared config resolver: `ui/src/lib/server/config.ts`
- Generic vault writer: `ui/src/lib/server/obsidian.ts`
- Builder export service: `ui/src/lib/server/builder-obsidian.ts`
- Export route: `POST /api/builder/requests/[id]/obsidian`
- Read/search routes:
  - `GET /api/obsidian/notes`
  - `GET /api/obsidian/notes/read?path=...`
- Builder UI action: `/builder`
- Memory UI: `/memory`

Supported environment variables:

```bash
OBSIDIAN_ENABLED=true
OBSIDIAN_VAULT_PATH=/Users/you/Documents/ObsidianVault
OBSIDIAN_JARBIS_ROOT=Jarbis
JARBIS_FEATURE_FLAG_BUILDER_OBSIDIAN_EXPORT=true
```

The same values can also be set through the `Obsidian` integration on the Settings page:

- `enabled`
- `vaultPath`
- `jarbisRoot`

Resolution order:

1. `OBSIDIAN_*` environment variables when present
2. stored `Obsidian` integration fields from Settings
3. defaults (`enabled=false`, `jarbisRoot=Jarbis`)

Vault folder structure:

- `Jarbis/00_System/`
- `Jarbis/01_Builds/`
- `Jarbis/02_Knowledge/`
- `Jarbis/03_Finance/`
- `Jarbis/04_Home/`
- `Jarbis/05_Groceries/`
- `Jarbis/06_Travel/`
- `Jarbis/07_Health/`
- `Jarbis/08_Ideas/`

Current Builder export behavior:

- stored Builder plans export to `Jarbis/01_Builds/`
- filenames are derived from the build request title and sanitized for filesystem safety
- if a filename already exists, Jarbis appends a timestamp instead of overwriting blindly
- exported markdown includes frontmatter plus the full Builder plan body and Codex prompt
- exported note references are stored back onto the Builder plan artifacts bundle so the Builder UI can show the latest linked note path

Phase 2 read/search behavior:

- `/memory` lists the latest Jarbis-managed markdown notes under the configured Obsidian root
- search is a lightweight direct filesystem scan scoped to the configured `Jarbis` root
- search returns title, relative path, metadata, and a matched snippet
- note reads parse simple frontmatter when present and return the full markdown content
- folder-scoped listing/search is available through the `folder` query parameter on `GET /api/obsidian/notes`

Current limitations:

- Jarbis still uses direct file scans rather than a background note index, so very large vaults may feel slower
- only simple frontmatter parsing is implemented today
- Builder plan exports are implemented today; other note export types are still future work
- if the vault path is invalid, the export route returns a friendly error instead of creating partial files

## Development

Recommended local structure:

```text
jarbis/
├── api/              # FastAPI backend
├── ui/               # Next.js app
├── pocketbase/       # PocketBase binary + pb_data
├── data/             # local JSON fallback storage
├── logs/
├── venv/             # Python virtualenv
└── start-jarbis.sh   # launches the full local stack
```

Run services individually from the repo root:

```bash
cd /Users/dmurljacic/jarbis

# PocketBase
./pocketbase/pocketbase serve --dir ./pocketbase/pb_data

# Python backend
./venv/bin/python -m uvicorn api.server:app --reload --host 127.0.0.1 --port 8000

# Next.js UI
cd ui
npm install
npm run dev
```

Or start everything together on macOS/Linux:

```bash
cd /Users/dmurljacic/jarbis
chmod +x ./start-jarbis.sh
./start-jarbis.sh
```

The combined launcher starts:

- PocketBase on `http://127.0.0.1:8090`
- the Python backend on `http://127.0.0.1:8000`
- the Next.js UI on `http://127.0.0.1:3000`

It writes logs to `logs/dev/` and stops all child processes on `Ctrl+C`.

Optional local assistant support:

- Run Ollama locally on `http://127.0.0.1:11434`
- Set `OLLAMA_MODEL` or `JARBIS_MODEL` if you want something other than `llama3.2`
- The main app uses Ollama for:
  - `/chat`
  - home dashboard brief generation
  - task Eisenhower classification
- Without Ollama:
  - the home dashboard brief falls back to local deterministic guidance
  - task Eisenhower classification falls back to local heuristics
  - chat returns a clear local-model error instead of silently switching providers

Useful verification commands from `ui/`:

```bash
npm run lint
npm run build -- --webpack
```

The extra `--webpack` avoids a Turbopack sandbox issue in this environment and still validates the app successfully.

Monte Carlo simulation API:

- The FastAPI backend now exposes `POST /api/simulate`.
- The engine lives under `simulations/` and uses NumPy `default_rng` with typed request and response models.
- Backend API tests import `api.server` directly via the repo-root `pytest.ini`, so no manual `PYTHONPATH` setup is needed.
- Phase 1 scenario endpoints now share the same backend foundation in `simulations/monte_carlo.py`:
  - `POST /api/simulate/house`
  - `POST /api/simulate/budget`
  - `POST /api/simulate/runway`
  - `POST /api/simulate/retirement`
  - `POST /api/simulate/project`
  - `POST /api/simulate/decision`
- What each scenario does:
  - house: down payment timing, payment range, affordability band, buy-now-vs-wait comparison
  - budget: overspend risk, downside monthly spend, category volatility, buffer recommendation
  - runway: months of survival under income disruption and reduced-expense assumptions
  - retirement: success through life expectancy, failure-age range, balance path, retirement-age band
  - project: total cost range, delay range, under-budget probability, alternative scenario comparison
  - decision: side-by-side comparison across supported scenario types using one ranking metric
- Run the simulation tests from the repo root with:

```bash
./venv/bin/python -m unittest tests.test_simulations
```

- Backend-only Monte Carlo API commands:

```bash
# start the backend
./venv/bin/python -m uvicorn api.server:app --reload

# run only the simulation API tests
./venv/bin/pytest -q tests/test_simulation_api.py tests/test_simulation_scenarios_api.py

# run all tests
./venv/bin/pytest -q
```

- Sample curl request:

```bash
curl -X POST http://127.0.0.1:8000/api/simulate \
  -H "Content-Type: application/json" \
  -d '{
    "current_savings": 25000,
    "monthly_contribution": 1500,
    "annual_income": null,
    "annual_expenses": null,
    "target_amount": 100000,
    "years": 5,
    "simulations": 10000,
    "annual_return_mean": 0.07,
    "annual_return_volatility": 0.15,
    "annual_inflation_mean": 0.025,
    "annual_inflation_volatility": 0.01,
    "one_time_shocks": [],
    "preset": "baseline",
    "seed": 42
  }'
```

- Additional sample curl commands:

```bash
curl -X POST http://127.0.0.1:8000/api/simulate/house \
  -H "Content-Type: application/json" \
  -d '{
    "current_savings": 40000,
    "monthly_savings": 2000,
    "target_home_price": 450000,
    "years": 5,
    "down_payment_percent": 0.2,
    "mortgage_interest_rate": 0.065,
    "property_tax_annual": 5400,
    "homeowners_insurance_annual": 1800,
    "closing_cost_estimate": 9000,
    "monthly_hoa": 150,
    "monthly_maintenance_reserve": 250,
    "seed": 42
  }'

curl -X POST http://127.0.0.1:8000/api/simulate/budget \
  -H "Content-Type: application/json" \
  -d '{
    "monthly_income": 7000,
    "fixed_monthly_expenses": 3200,
    "variable_monthly_expenses": {
      "groceries": 900,
      "travel": 400,
      "dining": 350
    },
    "emergency_spending_shock_amount": 1200,
    "emergency_spending_shock_probability": 0.15,
    "buffer_cash_reserve": 5000,
    "months": 12,
    "seed": 42
  }'

curl -X POST http://127.0.0.1:8000/api/simulate/runway \
  -H "Content-Type: application/json" \
  -d '{
    "cash_savings": 30000,
    "monthly_expenses": 5000,
    "reduced_monthly_expenses": 3800,
    "severance_total": 6000,
    "unemployment_monthly_income": 1200,
    "side_income_monthly": 400,
    "monthly_income_before_disruption": 7000,
    "income_disruption_probability": 1.0,
    "income_disruption_fraction_mean": 1.0,
    "income_disruption_fraction_volatility": 0.0,
    "months": 18,
    "seed": 42
  }'

curl -X POST http://127.0.0.1:8000/api/simulate/retirement \
  -H "Content-Type: application/json" \
  -d '{
    "current_retirement_balance": 250000,
    "annual_contributions": 18000,
    "retirement_age": 62,
    "current_age": 40,
    "life_expectancy_age": 90,
    "annual_spending_in_retirement": 70000,
    "withdrawal_rate": 0.04,
    "seed": 42
  }'

curl -X POST http://127.0.0.1:8000/api/simulate/project \
  -H "Content-Type: application/json" \
  -d '{
    "estimated_project_cost": 80000,
    "budget_limit": 90000,
    "cost_overrun_mean": 0.12,
    "cost_overrun_volatility": 0.08,
    "timeline_delay_months_mean": 2,
    "timeline_delay_months_volatility": 1,
    "financing_rate": 0.09,
    "financing_term_months": 36,
    "maintenance_follow_on_cost": 3000,
    "seed": 42
  }'

curl -X POST http://127.0.0.1:8000/api/simulate/decision \
  -H "Content-Type: application/json" \
  -d '{
    "scenarios": [
      {
        "scenario_type": "house",
        "scenario_name": "Buy in 5 years",
        "request": {
          "current_savings": 40000,
          "monthly_savings": 2000,
          "target_home_price": 450000,
          "years": 5,
          "down_payment_percent": 0.2,
          "mortgage_interest_rate": 0.065,
          "property_tax_annual": 5400,
          "homeowners_insurance_annual": 1800,
          "closing_cost_estimate": 9000
        }
      },
      {
        "scenario_type": "project",
        "scenario_name": "Renovate now",
        "request": {
          "estimated_project_cost": 80000,
          "budget_limit": 90000
        }
      }
    ],
    "comparison_horizon": 5,
    "ranking_metric": "success_probability",
    "seed": 42
  }'
```

- Example request:

```json
{
  "current_savings": 85000,
  "monthly_contribution": 1800,
  "annual_income": 165000,
  "annual_expenses": 118000,
  "target_amount": 250000,
  "years": 10,
  "simulations": 10000,
  "annual_return_mean": 0.07,
  "annual_return_volatility": 0.15,
  "annual_inflation_mean": 0.025,
  "annual_inflation_volatility": 0.01,
  "one_time_shocks": [
    {
      "year": 3,
      "amount": -35000,
      "probability": 0.35,
      "label": "Major home repair"
    }
  ],
  "preset": "baseline",
  "seed": 42
}
```

- Example response shape:

```json
{
  "inputs": { "...": "resolved inputs" },
  "yearly_results": [
    {
      "year": 1,
      "p10": 115400.23,
      "p50": 137122.18,
      "p90": 162445.77,
      "probability_hit_target": 0.02
    }
  ],
  "summary": {
    "final_p10": 228301.54,
    "final_p50": 344108.12,
    "final_p90": 511230.41,
    "overall_probability_hit_target": 0.79,
    "assumptions_used": {
      "preset": "baseline"
    },
    "warnings": []
  }
}
```

- Local run flow:

```bash
cd /Users/dmurljacic/jarbis

# terminal 1: Python backend
./venv/bin/python -m uvicorn api.server:app --reload --host 127.0.0.1 --port 8000

# terminal 2: Next.js UI
cd ui
npm run dev
```

- Then open `http://127.0.0.1:3000/simulator`.

If you want recipe image ingestion to work, the existing Python pipeline and local environment still need to be available from the repo root because `/api/upload-recipe` shells out to `scripts/recipe_ingest.py`.

Calendar integration notes:

- Google Calendar reads and writes go through `scripts/google_calendar_bridge.py`, which uses the existing Python Google Calendar client.
- Jarbis always creates events through the backend service layer first.
- If a writable Google calendar is configured, Jarbis attempts the Google write and stores the provider event id on success.
- If the Google bridge is unavailable, Jarbis keeps the event locally so the in-app calendar still reflects the planned item.
- Personal calendar remains read-only context by default.
- Tasks and assistant planning route to the configured tasks calendar when writes are enabled.
- Meal planning routes to the configured meal-planning calendar when present, otherwise to local storage.

Task reminder notes:

- The Tasks page now separates lightweight Quick Task capture from fuller Project capture without changing the underlying local-first persistence flow.
- If no due date is provided, a new quick task stays in Inbox by default.
- If a reminder is enabled without a custom time, Jarbis defaults that reminder to 9:00 AM local time.
- In-app reminder visibility works locally today through the Today, Upcoming, Overdue, and Needs Attention task sections.
- Real web push notifications now use:
  - `ui/public/task-reminders-sw.js` for service-worker `push` and `notificationclick` handling
  - `ui/src/app/api/push/subscribe/route.ts` for saving or removing push subscriptions and exposing the public VAPID key to the client
  - `ui/src/app/api/reminders/process/route.ts` for scheduler-driven delivery of due task reminders
  - `ui/src/lib/server/push.ts` for VAPID configuration, subscription persistence, due-task processing, and web-push sends
- Push subscriptions are persisted under the shared `pushSubscriptions` document, which means they live in PocketBase whenever `JARBIS_STORAGE_DRIVER=pocketbase`.
- Due reminders are processed server-side and will not resend unintentionally because tasks now track the last reminder timestamp that was pushed.
- Repeat reminders can optionally roll forward daily or weekly after a successful push delivery.
- Generate VAPID keys from `ui/` with:

```bash
npm run generate:vapid
```

- Required push environment variables:
  - `VAPID_PUBLIC_KEY`
  - `VAPID_PRIVATE_KEY`
  - `VAPID_SUBJECT`
  - optional client-side compatibility alias `NEXT_PUBLIC_VAPID_PUBLIC_KEY`
- Local development flow for real push without cron:
  1. set `JARBIS_STORAGE_DRIVER=pocketbase` and `POCKETBASE_URL=http://127.0.0.1:8090`
  2. generate VAPID keys from `ui/` with `npm run generate:vapid`
  3. set `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT`
  4. open `/tasks` and tap `Enable notifications`
  5. create a task with `reminderAt` due now or in the next minute
  6. revisit `/tasks` or trigger a task API write/read so Jarbis processes due reminders during normal usage
- Current limitation of this simplified version:
  - reminder push delivery is best-effort during page loads and task API activity unless you also run a scheduler against `/api/reminders/process`
- Required push environment variables for scheduled delivery:
  - `VAPID_SUBJECT`
  - `CRON_SECRET`
  - optional fallback `REMINDER_CRON_SECRET`
- Local-only HTTP development is not enough for real iPhone background push notifications. iPhone web push requires:
  - HTTPS
  - the app opened in Safari first
  - `Add to Home Screen`
  - launching Jarbis from the Home Screen icon
  - notification permission granted from a user action inside the installed app
  - a deployed scheduler or cron hitting `/api/reminders/process`
- Suggested deployment flow for iPhone push:
  1. Deploy the Next.js app over HTTPS.
  2. Set the VAPID env vars in the deployment target.
  3. Configure a scheduler:
     - on Vercel, `ui/vercel.json` already schedules `/api/reminders/process` every 5 minutes
     - on Vercel, set `CRON_SECRET` so the cron route stays protected
     - elsewhere, hit `/api/reminders/process` on a cron with `Authorization: Bearer $CRON_SECRET`
  4. On iPhone, open the deployed site in Safari.
  5. Use `Add to Home Screen`.
  6. Launch Jarbis from the Home Screen icon.
  7. Open `/tasks` and tap `Enable notifications`.
  8. Create a task with a reminder a few minutes in the future.
  9. Wait for the scheduler run and confirm the push notification appears.
- What still will not work on local dev:
  - true iPhone background push from `http://` localhost or LAN URLs
  - reliable Home Screen push without deployment and HTTPS
  - server-driven push delivery unless `/api/reminders/process` is actually being called by a scheduler

Vercel deployment notes:

- Deploy the Next.js app from `ui/`, not the repo root.
- Vercel should auto-detect the framework as Next.js once the Root Directory is `ui`.
- App Router is in use via `ui/src/app`.
- `ui/vercel.json` is already present for reminder cron scheduling.
- The current cron schedule is every 5 minutes. Vercel Hobby only supports daily cron jobs, so this cadence effectively requires Pro unless you intentionally lower it.
- On Vercel, Jarbis now defaults JSON state writes to `/tmp/jarbis-data` and `/tmp/jarbis-temp` to avoid filesystem write failures.
- `/tmp` on Vercel is ephemeral, so the app is deployable there for testing and lightweight usage, but it is not durable storage for tasks, settings, push subscriptions, or planner data.
- Features that shell out to Python are not fully Vercel-native today:
  - Google Calendar bridge actions
  - YNAB sync jobs
  - recipe ingestion
- For those features, keep a separate Python-capable worker/backend or treat them as unsupported in a pure Vercel deployment.

Money calendar sync environment:

- `PLANNED_SPENDING_CALENDAR_NAME=Planned Spending`
- `YNAB_TRANSACTIONS_CALENDAR_NAME=YNAB Transactions`
- `YNAB_SCHEDULED_CALENDAR_NAME=YNAB Scheduled`
- `YNAB_TARGETS_CALENDAR_NAME=YNAB Targets`
- optional `GOOGLE_PLANNED_SPENDING_CALENDAR_ID`
- optional `GOOGLE_YNAB_TRANSACTIONS_CALENDAR_ID`
- optional `GOOGLE_YNAB_SCHEDULED_CALENDAR_ID`
- optional `GOOGLE_YNAB_TARGETS_CALENDAR_ID`
- optional `GOOGLE_CALENDAR_AUTO_CREATE=true` to let Jarbis create missing calendars
- optional `YNAB_CALENDAR_TITLE_FORMAT=category_payee_amount`
- optional `YNAB_SYNC_SCHEDULED_TRANSACTIONS=true`
- optional `YNAB_SYNC_POSTED_TRANSACTIONS=true`
- optional `YNAB_SYNC_CATEGORY_TARGETS=true`
- optional `YNAB_POSTED_TRANSACTION_LOOKBACK_DAYS=365`
- optional `YNAB_INCLUDE_PENDING_TRANSACTIONS=true`
- optional `YNAB_ALLOWED_ACCOUNT_NAMES=Checking,Savings`
- optional `YNAB_ALLOWED_CATEGORY_NAMES=Groceries,Utilities`
- optional `YNAB_ORPHAN_EVENT_ACTION=delete`
- optional `YNAB_CALENDAR_DRY_RUN=false`
- optional `JARBIS_YNAB_CALENDAR_FULL_HISTORY=true`
- optional `JARBIS_YNAB_OUTPUT_SINCE_DATE=YYYY-MM-DD`
- optional `JARBIS_YNAB_CALENDAR_MAX_RESULTS=5000`
- `YNAB_DEFAULT_ACCOUNT_NAME` or `YNAB_PLANNED_SPENDING_ACCOUNT_NAME` if planned-spending events do not specify an account

Sync entry points from the repo root:

```bash
python3 scripts/sync_money_calendars.py
python3 scripts/sync_money_events_to_ynab.py
python3 scripts/sync_ynab_to_gcal.py
python3 scripts/sync_ynab_to_gcal.py --dry-run
```

The first and second both run the full money-calendar sync model. The third remains available as a YNAB-output-only wrapper.
`sync_ynab_to_gcal.py` also supports `--posted-only`, `--scheduled-only`, `--lookback-days`, `--exclude-pending`, `--allowed-account`, and `--allowed-category`.

Automatic hourly YNAB sync on macOS with `launchd`:

- Wrapper script:
  - `scripts/run_ynab_sync.sh`
- Optional health check:
  - `scripts/check_ynab_sync_health.sh`
- LaunchAgent path:
  - `~/Library/LaunchAgents/com.david.jarbis.ynab-sync.plist`
- Expected log files:
  - `~/jarbis/logs/ynab_sync.log`
  - `~/jarbis/logs/ynab_sync.err.log`

Recommended LaunchAgent contents:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
  <dict>
    <key>Label</key>
    <string>com.david.jarbis.ynab-sync</string>

    <key>ProgramArguments</key>
    <array>
      <string>/Users/dmurljacic/jarbis/scripts/run_ynab_sync.sh</string>
    </array>

    <key>WorkingDirectory</key>
    <string>/Users/dmurljacic/jarbis</string>

    <key>RunAtLoad</key>
    <true/>

    <key>StartInterval</key>
    <integer>3600</integer>

    <key>StandardOutPath</key>
    <string>/Users/dmurljacic/jarbis/logs/ynab_sync.log</string>

    <key>StandardErrorPath</key>
    <string>/Users/dmurljacic/jarbis/logs/ynab_sync.err.log</string>
  </dict>
</plist>
```

Verification commands:

```bash
mkdir -p /Users/dmurljacic/jarbis/logs
chmod +x /Users/dmurljacic/jarbis/scripts/run_ynab_sync.sh
chmod +x /Users/dmurljacic/jarbis/scripts/check_ynab_sync_health.sh

launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.david.jarbis.ynab-sync.plist 2>/dev/null || true
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.david.jarbis.ynab-sync.plist
launchctl kickstart -k gui/$(id -u)/com.david.jarbis.ynab-sync
launchctl list | grep com.david.jarbis.ynab-sync

tail -n 50 /Users/dmurljacic/jarbis/logs/ynab_sync.log
tail -n 50 /Users/dmurljacic/jarbis/logs/ynab_sync.err.log

/Users/dmurljacic/jarbis/scripts/check_ynab_sync_health.sh
```

Troubleshooting:

- Missing Python dependencies:
  If the wrapper starts but the sync fails immediately, activate the repo venv and rerun `python3 -m py_compile services/money_calendar_sync.py integrations/google_calendar_client.py scripts/sync_ynab_to_gcal.py` or the sync command manually to spot missing packages.
- Bad Google credentials or token:
  Check `GOOGLE_CLIENT_SECRET_PATH`, `GOOGLE_TOKEN_PATH`, and the error log. Re-auth with the same venv if the token has expired or the secret file moved.
- Dry-run accidentally enabled:
  Confirm `YNAB_CALENDAR_DRY_RUN=false` in your env. If dry-run is on, logs will show activity without writing calendar changes.
- Wrong working directory:
  The LaunchAgent now uses `/Users/dmurljacic/jarbis` as `WorkingDirectory` and calls the wrapper by absolute path. If you move the repo, update both the wrapper and plist.
- Wrong calendar name or ID:
  Check `YNAB_TRANSACTIONS_CALENDAR_NAME`, `YNAB_SCHEDULED_CALENDAR_NAME`, `GOOGLE_YNAB_TRANSACTIONS_CALENDAR_ID`, and `GOOGLE_YNAB_SCHEDULED_CALENDAR_ID`. Auto-create only works if `GOOGLE_CALENDAR_AUTO_CREATE=true`.
- No eligible YNAB transactions found:
  Check your lookback window, posted/scheduled toggles, pending filter, and account/category allowlists. The sync logs include scanned, eligible, created, updated, and skipped counts.

Changing cadence:

- Hourly uses `StartInterval = 3600`.
- Every 15 minutes uses `StartInterval = 900`.
- After editing the plist, reload it:

```bash
launchctl bootout gui/$(id -u) ~/Library/LaunchAgents/com.david.jarbis.ynab-sync.plist
launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.david.jarbis.ynab-sync.plist
```

## Current Feature Status

- Home: working
  Displays live local metrics, Ollama-backed assistant summary, quick actions, approvals, and active plans.
- Ask: working
  Sends chat messages through the app’s Ollama-backed `/api/chat` route and reports model errors clearly if the local model is unavailable.
- Calendar: working
  Shows month, week, and day planning views with meals, prep sessions, local events, and all accessible Google Calendar sources together. Each calendar can be toggled on or off in the planner, and visibility preferences persist across reloads. Assistant-created events are validated server-side and refresh the visible calendars right after creation.
- Tasks: working
  Create, edit, delete, filter, sort, and persist tasks. Eisenhower classification is available and falls back cleanly if Ollama is unavailable.
- Recipes: working
  List, search, create, edit, delete, and persist recipes. Existing upload/review endpoints remain available.
- Meal Plan: working
  Flexible dated meals and prep sessions persist to `data/meal_plan.json`, feed the Calendar module, and still support a next-five-dinners summary.
- Grocery: working
  Create, edit, delete, toggle, group by category, and persist items.
- Money: working
  Create, edit, delete, and persist money events with explicit YNAB-safe UX rules. The Google Calendar sync now uses four calendars: `Planned Spending` for planning input, `YNAB Transactions` for posted YNAB output, `YNAB Scheduled` for scheduled YNAB output, and `YNAB Targets` for category target reminders. The Money page surfaces the generated YNAB calendar feed with sync-now controls, recent job history, and filters for account, category, direction, scheduled vs posted, cleared state, amount threshold, and date range.
- CFO: working
  Track financial accounts, planning assumptions, scenario comparisons, planning events, financial goals, and yearly projections. The module now supports scenario controls for contribution stops, savings increases, Bitcoin or crypto value assumptions, and a future house purchase with mortgage math. Data persists to `data/cfo.json`, and the forecast now separates cash, invested assets, retirement assets, crypto, debt, and housing impact in the yearly model.
- Streaming: working
  Track watchlist, continue-watching progress for shows and movies, watched history, ratings, likes, notes, upcoming releases, and preference-aware recommendations. The page includes practical search, filter, and sort controls, quick progress actions, and persistence to `data/streaming.json`. Discovery and releases currently come from a structured local catalog while the TMDB / Watchmode / OMDb integration layer remains scaffolded.
- Settings / Integrations: working foundation
  Save settings, display integration config fields, resolve local runtime defaults, and test Ollama connectivity including whether the configured model appears in `/api/tags`. Google Calendar now includes default routing fields for personal, tasks, meal planning, and money calendars, but broader external auth remains scaffolded.
- Persistence layer: working
  Tasks, recipes, meal plan, grocery items, money events, and integration settings all persist through a centralized adapter-backed store and survive restarts.
- UI location: current
  The active app lives in `/ui`; there is no need to run a separate `jarbis-ui` checkout for normal development.

## Money Calendar Sync Model

- `Planned Spending` is planning input only.
  Events you create there are read by Jarbis and can create placeholder scheduled transactions in YNAB.
- `YNAB Transactions` is generated output only for posted YNAB transactions.
- `YNAB Scheduled` is generated output only for scheduled YNAB transactions.
- `YNAB Targets` is generated output only for YNAB category target reminders.
  Jarbis mirrors YNAB data into these calendars, but never reads them back into YNAB.
- YNAB transaction coverage:
  Posted historical transactions and scheduled future transactions are mirrored separately so the planner can show settled activity and future cash movement independently.
- Ownership rules:
  - `Planned Spending` owns the initial intent before a placeholder is materially edited in YNAB.
  - YNAB becomes the source of truth once the linked scheduled transaction or resulting real transaction is materially changed.
  - If a planned event changes before YNAB is finalized, Jarbis can update the placeholder’s date, amount, payee, category, account, and recurrence.
  - If a planned event is deleted before YNAB is finalized, Jarbis will attempt to remove the placeholder safely.
  - If YNAB has already been finalized, planned-event deletes or edits no longer overwrite it.
- Persistent link state lives in `data/money_calendar_sync.json`.
  Each record stores the planned event id, linked YNAB scheduled/actual ids, generated YNAB calendar event id, sync state, ownership state, fingerprints, and last sync timestamp.
- Sync job history also lives in `data/money_calendar_sync.json`.
  Each job stores the sync type, status, timestamps, item count, warnings, errors, and a short note so you can tell whether the last refresh actually succeeded.
- Deduplication:
  - posted items use `transaction:<ynab_transaction_id>`
  - scheduled items use `scheduled:<ynab_scheduled_transaction_id>`
  - those sync keys are written into the generated calendar event metadata
  - sync metadata is also stored in Google Calendar `extendedProperties.private` when available
  - later syncs update the existing event instead of creating duplicates
  - stale calendar events are removed if the corresponding YNAB item disappears
- Calendar field mapping:
  - title: configurable title format, default `Category - Payee - Amount`
  - date: transaction date or next scheduled date
  - amount: signed YNAB amount
  - payee: payee name
  - category: category name
  - account: account name
  - status: posted vs scheduled
  - cleared: cleared / uncleared / reconciled / scheduled
  - pending: whether YNAB marks the transaction unapproved
  - transfer: transfer account name if present
  - scheduled frequency: YNAB scheduled frequency when the item comes from a scheduled transaction
  - memo: YNAB memo with Jarbis metadata removed from the visible memo line
  - metadata: sync key, ownership state, source provider, transaction ids, and last synced timestamp
- Output filtering:
  - you can independently turn scheduled and posted transaction sync on or off
  - posted sync supports a configurable lookback window
  - pending transactions can be excluded
  - account-name and category-name allowlists can narrow what is mirrored into the `YNAB Transactions` and `YNAB Scheduled` calendars
- Output calendars:
  - posted items sync only to `YNAB Transactions`
  - scheduled items sync only to `YNAB Scheduled`
  - target reminders sync only to `YNAB Targets`
  - reruns update the existing event in the matching calendar instead of creating a duplicate
- Category target sync:
  - category target fields are read from the YNAB categories endpoint
  - Jarbis normalizes `goal_type`, `goal_target`, `goal_target_date`, `goal_target_month`, `goal_percentage_complete`, `goal_under_funded`, and `goal_snoozed_at`
  - `goal_target_date` is preferred, with `goal_target_month` used only as a backward-compatible fallback
  - target sync keys use `target:<category_id>`
  - categories without meaningful target metadata are skipped
  - target amounts and underfunded values are converted from YNAB milliunits to USD dollars before formatting
- Structured logs include:
  - calendar missing or created
  - sync started and finished summaries
  - placeholder transaction created
  - duplicate prevented
  - YNAB transaction finalized
  - YNAB calendar event created or updated in the correct destination calendar
  - skipped overwrite due to ownership rules
- Current limitations:
  - the UI currently reads the generated output calendar and sync store rather than pulling raw YNAB transactions directly into Next.js
  - title formatting is env-configurable today, not yet editable in Settings
  - calendar history is bounded by the configured Google Calendar fetch size
  - dry-run mode intentionally does not persist sync-store job history or record mutations

## Calendar and Meal Planning Notes

- Calendar module:
  The `/calendar` page combines three kinds of items into one planner view:
  - local or Google-backed calendar events
  - dated meal-plan entries
  - meal-prep sessions
- Connected calendars:
  Jarbis now asks Google Calendar for the full list of calendars accessible to the connected account, including primary, shared, read-only, and writable calendars when available. The planner merges those Google calendars with Jarbis-owned overlays like Meal Planning, Tasks, Personal, and Money so you can filter everything from one source list.
- Visibility toggles:
  Each connected calendar has a persisted on/off toggle plus bulk `Show all`, `Hide all`, and `Reset defaults` actions. Hiding every source is allowed. Turning a calendar back on refetches that source immediately without requiring an app restart.
- Source-aware overlays:
  The planner can also filter by source category, including personal context, meal planning, money overlays, tasks, assistant-created events, and general calendar events. Calendar visibility and source visibility work together, so you can hide a noisy calendar or temporarily show only meal-planning overlays.
- Filter presets:
  Named planner presets can save both visible calendars and visible source categories. Presets are stored in `data/calendar.json` and can be reapplied or deleted from the calendar page.
- Preference persistence:
  Calendar visibility preferences, source-filter preferences, and filter presets are stored in `data/calendar.json` through the shared service layer, not browser-only local storage. If no preference exists yet, Jarbis falls back to sensible defaults like the primary calendar, selected Google calendars, mapped module calendars, and all source categories on. Saved preferences survive reloads and are preserved even if a calendar is temporarily unavailable.
- View modes:
  Jarbis currently supports month, week, and day views plus direct date selection.
- Flexible meal planning:
  Meal plan entries are no longer limited to a fixed five-day layout. Each entry can now be assigned to any specific date with a meal type, title, recipe link, notes, and servings.
- Meal prep sessions:
  Prep sessions have their own dated records with optional start and end times, notes, and linked meal entries. They appear in both the Meal Plan page and the Calendar view.
- Assistant-driven calendar creation:
  `/api/calendar/assistant` asks Ollama to return structured calendar action JSON only. The backend validates that action, routes it to the correct writable calendar, creates the event, and then the UI refreshes the visible calendar range immediately.
- Calendar routing defaults:
  Google Calendar settings can define separate targets for:
  - personal read-only context
  - tasks and assistant planning
  - meal planning
  - money context
  If no writable Google target is configured, Jarbis safely falls back to local calendar storage.
  Visibility filtering is separate from write routing, so hiding a calendar in the planner does not change which calendar a module writes to.
- Event creation routing:
  Manual event creation now supports source-aware auto routing. For example, task and assistant events prefer the Tasks & Planning calendar, while meal and prep events prefer the Meal Planning calendar. You can still override the destination calendar manually when a writable target exists.
- Recurring event preparation:
  The calendar contract now carries a simple recurrence rule shape and can pass an RRULE through to Google Calendar when one is supplied. The current UI exposes a lightweight repeat-frequency choice and keeps the full recurring model intentionally simple for now.
- Refresh behavior:
  Toggling visibility refetches the current date range with the selected source ids. After a successful calendar write, Jarbis refreshes the planner and makes sure the matching Jarbis overlay calendar is visible so the new event appears right away.
- Current limitations:
  The current Google Calendar integration depends on the local Python bridge and existing credentials. It does not yet provide a full in-app OAuth onboarding flow or conflict-resolution UI for multi-user edits.
  If the active Python environment is missing the Google client dependencies, Jarbis now returns a clear integration status instead of crashing the planner.
  Google visibility filtering only affects what the planner shows. It does not yet change sync cadence, background refresh policy, or provider-side subscriptions.

## CFO Forecasting Notes

- Supported assumptions:
  Annual gross income, annual net savings contribution, annual retirement contribution, employer retirement contribution, annual spending, inflation, salary growth, savings growth, investment return, retirement return, cash return, crypto return, debt interest assumption, debt payoff strategy, FI target, ages, projection start year, projection horizon, household retirement year target, a simple earned-income tax placeholder, a capital-gains placeholder, a retirement-withdrawal placeholder, recurring household cashflow lines, and a retirement withdrawal plan.
- Monthly household planning:
  Each scenario can carry recurring income or expense lines with cadence, start and end years, yearly growth, tax treatment, and source tags. The snapshot turns those into a monthly plan summary so the page shows the near-term household picture as well as the long-term forecast.
- Contribution routing:
  Contribution-routing rules let taxable savings, retirement contributions, employer retirement dollars, and retirement withdrawals land in specific tracked accounts. This keeps the planning model simple today and prepares the document structure for future YNAB, Plaid, and CSV imports.
- Supported scenario tools:
  Slow down or stop contributions after a target year, grow taxable savings by a chosen yearly percentage, apply a manual Bitcoin or crypto value scenario, and model a future house purchase with down payment, closing costs, mortgage, taxes, insurance, maintenance, and HOA.
- Included preset scenarios:
  Base Case, Stop Contributions in 7 Years, Savings Increase 3% Per Year, Bitcoin Upside Case, Buy House in 2030, Conservative Market Return, and Aggressive Savings Case can be added directly from the CFO scenario dashboard, then duplicated or edited.
- Planning events:
  The CFO module supports one-time or recurring planning events that can affect cash, invested assets, retirement assets, crypto, debt, or home value.
- Source and reconciliation layer:
  Accounts can now carry source metadata that distinguishes manual, CSV, and future synced records. Reconciliation statuses use `unmatched`, `suggested_match`, `matched`, `duplicate`, or `conflict` so the UI can show which records need review.
- Import and sync job history:
  The CFO document now stores lightweight job history for CSV imports, future sync attempts, manual refreshes, and validation runs. The UI surfaces recent jobs with timestamps and status summaries for trust and debugging.
- Advisor-style summaries:
  Planning insights are derived from actual snapshot data such as savings pace, target timing, asset concentration, upcoming household events, and conservative-scenario gaps. They are intentionally short, factual, and non-magical.
- Core formulas:
  Investments use `end_balance = start_balance * (1 + return) + contribution`.
- Core formulas:
  Taxable earned income uses `gross income + pretax recurring income - pretax recurring expenses - employee retirement contribution`, then applies the simple earned-income tax placeholder.
- Core formulas:
  Spendable cash for the year uses after-tax earned income, after-tax recurring income, withdrawal proceeds, spending, recurring after-tax expenses, taxable savings, debt paydown, and housing changes.
- Core formulas:
  Spending and FI target both inflate yearly using the active inflation assumption.
- Core formulas:
  Taxable savings can grow with the base savings growth rate and, if enabled, an additional scenario-specific yearly increase starting in the chosen year.
- Core formulas:
  Contribution-change scenarios reduce taxable, retirement, or all contributions starting in the configured year by the configured reduction percentage.
- Core formulas:
  Retirement withdrawal modeling can start in a chosen year, grow over time, and either pull from retirement first or pro-rate across retirement and taxable invested assets. The current milestone uses simple placeholder tax rates for those withdrawals.
- Core formulas:
  Debt uses simple yearly interest and paydown logic, while a house-purchase mortgage uses the standard amortization formula `payment = principal * [r * (1+r)^n] / [(1+r)^n - 1]` with yearly roll-forward.
- House purchase logic:
  The purchase year subtracts down payment and closing costs from cash, adds a home asset, creates a mortgage liability, and then rolls forward yearly mortgage payments plus ongoing property tax, insurance, maintenance, HOA, and rent replacement assumptions.
- Bitcoin or crypto logic:
  This is assumption-based only in the current milestone. A scenario can treat the chosen value as the crypto year-end balance, manually override the crypto bucket, or switch the bucket to a higher long-term growth path from the chosen year onward.
- Comparison logic:
  Scenario comparison now focuses on side-by-side outcomes like ending net worth, delta versus the base case, FI timing, Coast FIRE timing, debt-free timing, and which assumptions differ from the base setup.
- Product framing:
  The CFO page is designed to answer strategy questions in plain language, with short scenario-impact summaries that explain whether a path gets you there sooner, later, or at a higher or lower ending net worth.
- Simplifications:
  The model is still planning-grade, not tax-grade or accountant-grade. Monthly planning uses recurring-line foundations instead of a full month-by-month ledger, tax handling still uses placeholders instead of brackets, reconciliation uses practical heuristics instead of a full matching engine, and the app does not yet model stock grants, account-level lot tracking, or live market data.
- Recommended next CFO milestone:
  Attach live provider pulls to the sync adapters, add account-history snapshots plus provider transaction mappings, and let approved imports update the CFO document through a guided reconciliation flow.

## Recommended Next Milestone

Connect the app-wide service layer to a real agent orchestration workflow:

- persist task, grocery, and meal-plan changes into a shared event log
- let Ollama or hosted LLMs generate grounded suggestions from those records
- replace remaining mock integration tests with real auth flows for Gmail, Google Calendar, and YNAB read-only sync
