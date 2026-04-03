/**
 * Canonical Builder planning service.
 *
 * This module turns a normalized feature request into the structured Builder
 * plan shape, using deterministic generation today and pluggable providers
 * later without changing the outward contract.
 */
import { generateBuilderDocumentationNotes } from "@/lib/builder-docs";
import { getResolvedSettings } from "@/lib/server/config";
import {
  resolveBuilderPlanProvider,
} from "@/lib/server/builder-provider";
import { generateBuilderQaChecklist } from "@/lib/builder-qa";
import { generateCodexImplementationPrompt } from "@/lib/builder-codex-prompt";
import { BUILDER_AGENT_PROMPT_VERSION, buildBuilderAgentUserPrompt, getBuilderAgentSystemPrompt } from "@/lib/server/builder-prompts";
import { inspectRepository } from "@/lib/server/repo-inspector";
import { validateBuilderPlanOutput } from "@/lib/server/validators";
import type {
  BuilderArchitectureComponent,
  BuilderBuildPlan,
  BuilderBuildRequest,
  BuilderFileTask,
  BuilderImpactedSystem,
  BuilderImplementationStep,
  BuilderPlanChange,
  BuilderPlanIssue,
  BuilderPlanTestCase,
  BuilderReuseOpportunity,
  RepoInspectorOutput,
  SettingsData,
} from "@/lib/types";
import type {
  BuilderLogger,
  BuilderPlanProvider,
  BuilderPlanProviderRegistry,
} from "@/lib/server/builder-provider";

type GenerateBuilderPlanOptions = {
  provider?: BuilderPlanProvider | null;
  providerRegistry?: BuilderPlanProviderRegistry;
  logger?: BuilderLogger;
  settings?: SettingsData;
};

function nowIso() {
  return new Date().toISOString();
}

function createBuilderLogger(): BuilderLogger {
  function log(level: "info" | "warn" | "error", message: string, metadata?: Record<string, unknown>) {
    let payload = "";
    if (metadata) {
      try {
        payload = ` ${JSON.stringify(metadata)}`;
      } catch {
        payload = " [metadata_unserializable]";
      }
    }
    console[level](`[builder] ${message}${payload}`);
  }

  return {
    info(message, metadata) {
      log("info", message, metadata);
    },
    warn(message, metadata) {
      log("warn", message, metadata);
    },
    error(message, metadata) {
      log("error", message, metadata);
    },
  };
}

function normalizeRequest(input: BuilderBuildRequest): BuilderBuildRequest {
  return {
    title: input.title.trim(),
    featureRequest: input.featureRequest.trim(),
    context: input.context.trim(),
    goals: input.goals.map((item) => item.trim()).filter(Boolean),
    constraints: input.constraints.map((item) => item.trim()).filter(Boolean),
    requestedBy: input.requestedBy.trim(),
  };
}

function inferRequestTitle(request: BuilderBuildRequest) {
  if (request.title) {
    return request.title;
  }

  const sentence = request.featureRequest.split(/[.!?\n]/)[0]?.trim() || "New Jarbis feature";
  return sentence.length > 100 ? `${sentence.slice(0, 97).trim()}...` : sentence;
}

function matchesAny(text: string, terms: string[]) {
  return terms.some((term) => text.includes(term));
}

function appendUniqueSystem(target: BuilderImpactedSystem[], system: BuilderImpactedSystem) {
  if (!target.some((item) => item.key === system.key)) {
    target.push(system);
  }
}

function buildSearchText(request: BuilderBuildRequest) {
  return `${request.title} ${request.featureRequest} ${request.context} ${request.goals.join(" ")} ${request.constraints.join(" ")}`.toLowerCase();
}

function detectImpactedSystems(request: BuilderBuildRequest): BuilderImpactedSystem[] {
  const systems: BuilderImpactedSystem[] = [];
  const text = buildSearchText(request);

  appendUniqueSystem(systems, {
    key: "next-server",
    label: "Next.js server layer",
    reason: "Most maintained application behavior in Jarbis flows through Next route handlers and ui/src/lib/server services.",
    existingModules: [
      "ui/src/app/api",
      "ui/src/lib/server/config.ts",
      "ui/src/lib/server/store.ts",
    ],
  });

  appendUniqueSystem(systems, {
    key: "ui-surface",
    label: "Next.js app pages and client components",
    reason: "Most user-facing workflows in Jarbis are exposed through server pages plus interactive client components.",
    existingModules: [
      "ui/src/app",
      "ui/src/components",
      "ui/src/lib/api.ts",
    ],
  });

  if (matchesAny(text, ["persist", "store", "save", "history", "mapping", "preference", "settings", "target", "category"])) {
    appendUniqueSystem(systems, {
      key: "persistence",
      label: "Shared persistence adapter",
      reason: "The request implies durable state or configuration, so it should use the shared JSON/PocketBase storage boundary.",
      existingModules: [
        "ui/src/lib/server/persistence.ts",
        "ui/src/lib/server/store.ts",
        "data/",
      ],
    });
  }

  if (matchesAny(text, ["calendar", "event", "schedule", "reminder"])) {
    appendUniqueSystem(systems, {
      key: "calendar",
      label: "Calendar service and assistant flow",
      reason: "Calendar behavior is already centralized in the calendar service and related route handlers.",
      existingModules: [
        "ui/src/lib/server/calendar.ts",
        "ui/src/app/api/calendar/route.ts",
        "ui/src/app/api/calendar/assistant/route.ts",
      ],
    });
  }

  if (matchesAny(text, ["money", "budget", "ynab", "plaid", "transaction", "finance", "category"])) {
    appendUniqueSystem(systems, {
      key: "money",
      label: "Money and YNAB service boundaries",
      reason: "The request overlaps the existing money calendar, CFO, or YNAB sync logic already present in the repo.",
      existingModules: [
        "ui/src/lib/server/money-calendar.ts",
        "ui/src/lib/server/cfo.ts",
        "ui/src/lib/server/cfo-sync.ts",
        "services/money_calendar_sync.py",
      ],
    });
  }

  if (matchesAny(text, ["google calendar", "google", "oauth", "bridge", "ynab", "calendar sync"])) {
    appendUniqueSystem(systems, {
      key: "python-bridge",
      label: "Python integration bridge",
      reason: "Part of the live calendar and YNAB integration path still depends on Python clients and bridge scripts.",
      existingModules: [
        "ui/src/lib/server/google-calendar-bridge.ts",
        "scripts/google_calendar_bridge.py",
        "integrations/google_calendar_client.py",
        "integrations/ynab_client.py",
      ],
    });
  }

  if (matchesAny(text, ["sync", "job", "cron", "automation", "background", "refresh"])) {
    appendUniqueSystem(systems, {
      key: "automation",
      label: "Background sync and automation hooks",
      reason: "The request implies scheduled or triggered work that should follow existing cron or script execution patterns.",
      existingModules: [
        "ui/src/app/api/reminders/process/route.ts",
        "ui/src/app/api/money-calendar-sync/route.ts",
        "ui/vercel.json",
        "scripts/run_ynab_sync.sh",
      ],
    });
  }

  return systems;
}

function createChange(
  title: string,
  summary: string,
  touchedAreas: string[],
  details: string[],
  priority: BuilderPlanChange["priority"] = "medium",
): BuilderPlanChange {
  return {
    title,
    summary,
    touchedAreas,
    details,
    priority,
  };
}

function createIssue(
  type: BuilderPlanIssue["type"],
  title: string,
  description: string,
  mitigation?: string,
): BuilderPlanIssue {
  return {
    type,
    title,
    description,
    mitigation,
  };
}

function buildReuseOpportunities(request: BuilderBuildRequest, impactedSystems: BuilderImpactedSystem[]): BuilderReuseOpportunity[] {
  const text = buildSearchText(request);
  const opportunities: BuilderReuseOpportunity[] = [
    {
      title: "Reuse the existing Next.js route-handler pattern",
      summary: "Route handlers in the app already validate input and delegate to server-side services.",
      sourceFiles: [
        "ui/src/app/api/tasks/route.ts",
        "ui/src/app/api/streaming/route.ts",
        "ui/src/lib/server/validators.ts",
      ],
      rationale: "This keeps controller logic thin and matches the maintained app architecture.",
    },
    {
      title: "Reuse server-domain modules in ui/src/lib/server",
      summary: "Jarbis already centralizes feature logic in server-side domain modules instead of embedding it directly in routes or components.",
      sourceFiles: [
        "ui/src/lib/server/store.ts",
        "ui/src/lib/server/calendar.ts",
        "ui/src/lib/server/money-calendar.ts",
      ],
      rationale: "A new feature can plug into the same service layer and stay accessible to routes, UI pages, and future agents.",
    },
  ];

  if (impactedSystems.some((item) => item.key === "money")) {
    opportunities.push({
      title: "Extend the existing money-calendar orchestration",
      summary: "The repo already has a money-calendar bridge that connects budget data, calendar events, and sync execution.",
      sourceFiles: [
        "ui/src/lib/server/money-calendar.ts",
        "ui/src/app/api/money-calendar-sync/route.ts",
        "services/money_calendar_sync.py",
      ],
      rationale: "YNAB-related features should extend this path rather than creating a new finance-to-calendar integration stack.",
    });
  }

  if (impactedSystems.some((item) => item.key === "calendar")) {
    opportunities.push({
      title: "Extend the existing calendar service boundary",
      summary: "Calendar behavior is already normalized through one main service and related assistant routes.",
      sourceFiles: [
        "ui/src/lib/server/calendar.ts",
        "ui/src/app/api/calendar/route.ts",
        "ui/src/app/api/calendar/assistant/route.ts",
      ],
      rationale: "Calendar-facing builder plans should hook into the current service flow instead of creating a separate event model.",
    });
  }

  if (matchesAny(text, ["ynab", "category", "calendar"])) {
    opportunities.push({
      title: "Reuse the Google Calendar and YNAB bridge code",
      summary: "The current repo already has bridge code for syncing budget-related context into calendar events.",
      sourceFiles: [
        "ui/src/lib/server/google-calendar-bridge.ts",
        "scripts/google_calendar_bridge.py",
        "integrations/ynab_client.py",
        "integrations/google_calendar_client.py",
      ],
      rationale: "Category-target features should piggyback on the existing bridge instead of adding a second integration pipeline.",
    });
  }

  return opportunities;
}

function buildArchitectureComponents(impactedSystems: BuilderImpactedSystem[]): BuilderArchitectureComponent[] {
  const components: BuilderArchitectureComponent[] = [
    {
      name: "Feature contracts",
      responsibility: "Define the request, plan, and supporting domain shapes shared across routes, services, and future model providers.",
      insertionPoints: [
        "ui/src/lib/types.ts",
        "ui/src/lib/server/validators.ts",
      ],
    },
    {
      name: "Server-side planning or orchestration service",
      responsibility: "Own the feature workflow, provider routing hooks, and domain-specific business logic.",
      insertionPoints: [
        "ui/src/lib/server",
      ],
    },
    {
      name: "API boundary",
      responsibility: "Validate request payloads, invoke the service layer, and expose stable JSON for the UI and future agents.",
      insertionPoints: [
        "ui/src/app/api",
      ],
    },
    {
      name: "User-facing control surface",
      responsibility: "Expose the workflow through an existing page or focused panel in the maintained Next.js app.",
      insertionPoints: [
        "ui/src/app",
        "ui/src/components",
      ],
    },
  ];

  if (impactedSystems.some((item) => item.key === "persistence")) {
    components.push({
      name: "Durable state boundary",
      responsibility: "Persist settings, mappings, requests, or plan history through the shared adapter so JSON and PocketBase stay aligned.",
      insertionPoints: [
        "ui/src/lib/server/persistence.ts",
        "ui/src/lib/server/store.ts",
      ],
    });
  }

  if (impactedSystems.some((item) => item.key === "python-bridge")) {
    components.push({
      name: "Integration bridge",
      responsibility: "Handle provider-specific or Python-only integration calls while keeping the app-facing service boundary stable.",
      insertionPoints: [
        "ui/src/lib/server/google-calendar-bridge.ts",
        "scripts/google_calendar_bridge.py",
        "integrations/",
      ],
    });
  }

  return components;
}

function buildProposedArchitecture(request: BuilderBuildRequest, impactedSystems: BuilderImpactedSystem[]) {
  const primarySurface = impactedSystems[0]?.label || "Next.js service layer";
  const decisionNotes = [
    `Use the maintained ${primarySurface} as the canonical orchestration surface for this feature.`,
    "Keep the builder output and any future model calls provider-agnostic behind a small interface.",
  ];

  if (impactedSystems.some((item) => item.key === "python-bridge")) {
    decisionNotes.push("Use the existing Python bridge only where live integration clients already require it.");
  }

  if (impactedSystems.some((item) => item.key === "persistence")) {
    decisionNotes.push("Persist new state through the shared adapter instead of writing a new sidecar JSON file.");
  }

  return {
    summary: `Implement ${request.title} through the maintained Next.js service layer first, extend existing domain modules where possible, and keep external integrations behind narrow bridge boundaries so future agents can reuse the same workflow.`,
    components: buildArchitectureComponents(impactedSystems),
    decisionNotes,
  };
}

function buildDataModelChanges(request: BuilderBuildRequest, impactedSystems: BuilderImpactedSystem[]) {
  const text = buildSearchText(request);
  const changes: BuilderPlanChange[] = [];

  if (matchesAny(text, ["ynab", "category", "target", "calendar"])) {
    changes.push(
      createChange(
        "Store calendar-target category mapping state",
        "Persist the mapping between YNAB target categories and their calendar display or sync behavior.",
        [
          "ui/src/lib/types.ts",
          "ui/src/lib/server/store.ts",
          "ui/src/lib/server/persistence.ts",
          "ui/src/lib/server/money-calendar.ts",
        ],
        [
          "Add a typed shape for category-to-calendar preferences or sync mappings.",
          "Keep the schema additive so JSON and PocketBase drivers can support it through the same adapter.",
          "Store only the feature configuration needed to rebuild or resync calendar events.",
        ],
        "high",
      ),
    );
  } else if (impactedSystems.some((item) => item.key === "persistence")) {
    changes.push(
      createChange(
        "Add a dedicated persisted document or settings block",
        "Model durable state through the shared persistence adapter rather than a one-off file.",
        [
          "ui/src/lib/types.ts",
          "ui/src/lib/server/persistence.ts",
          "ui/src/lib/server/store.ts",
        ],
        [
          "Choose whether the feature belongs in existing settings or in a separate persisted document.",
          "Keep the schema additive and version-tolerant.",
        ],
        "medium",
      ),
    );
  }

  return changes;
}

function buildApiServiceChanges(request: BuilderBuildRequest, impactedSystems: BuilderImpactedSystem[]) {
  const changes: BuilderPlanChange[] = [
    createChange(
      "Expose or extend a thin Next.js API boundary",
      "Validate input in a route handler and delegate the real work to a server-side domain service.",
      [
        "ui/src/app/api",
        "ui/src/lib/server/validators.ts",
      ],
      [
        "Follow the same route shape already used for Tasks, Streaming, Settings, and the current Builder endpoint.",
        "Keep validation at the boundary and avoid embedding business logic directly in the route.",
      ],
      "high",
    ),
  ];

  if (impactedSystems.some((item) => item.key === "money")) {
    changes.push(
      createChange(
        "Extend money-calendar orchestration",
        "Use the existing money-calendar service boundary to read YNAB data, enrich it with target-category logic, and prepare calendar-facing outputs.",
        [
          "ui/src/lib/server/money-calendar.ts",
          "ui/src/app/api/money-calendar-sync/route.ts",
          "services/money_calendar_sync.py",
        ],
        [
          "Keep provider-specific sync code behind the existing service and script boundary.",
          "Return normalized app-friendly data to the route or UI layer.",
        ],
        "high",
      ),
    );
  }

  if (impactedSystems.some((item) => item.key === "python-bridge")) {
    changes.push(
      createChange(
        "Preserve the Python bridge as an implementation detail",
        "If live integration calls are required, route them through the existing bridge rather than exposing Python concerns to the UI.",
        [
          "ui/src/lib/server/google-calendar-bridge.ts",
          "scripts/google_calendar_bridge.py",
          "integrations/ynab_client.py",
        ],
        [
          "Keep the app-facing TypeScript service contract stable.",
          "Log bridge failures and degrade gracefully where possible.",
        ],
        "medium",
      ),
    );
  }

  if (matchesAny(buildSearchText(request), ["assistant", "agent", "model", "ollama", "openai"])) {
    changes.push(
      createChange(
        "Add provider-routing hooks",
        "Keep any model or agent behavior behind a narrow provider interface so local, Ollama, or hosted providers can be swapped later.",
        [
          "ui/src/lib/server/config.ts",
          "ui/src/lib/server/ollama.ts",
          "ui/src/lib/server",
        ],
        [
          "Use dependency injection through service options where practical.",
          "Record provider selection and fallback behavior in logs.",
        ],
        "medium",
      ),
    );
  }

  return changes;
}

function buildUiChanges(request: BuilderBuildRequest, impactedSystems: BuilderImpactedSystem[]) {
  const changes: BuilderPlanChange[] = [
    createChange(
      "Add a focused UI control surface",
      "Expose the feature through an existing page, settings panel, or a new focused surface in the maintained UI app.",
      [
        "ui/src/app",
        "ui/src/components",
      ],
      [
        "Follow the current server-page plus client-component split used across the app.",
        "Keep the first UI focused on the core feature workflow rather than broad dashboard expansion.",
      ],
      "medium",
    ),
  ];

  if (impactedSystems.some((item) => item.key === "money") && impactedSystems.some((item) => item.key === "calendar")) {
    changes.push(
      createChange(
        "Add category-to-calendar configuration controls",
        "Let the user review or tune which YNAB target categories surface on the calendar and how they are labeled.",
        [
          "ui/src/app/money/page.tsx",
          "ui/src/app/calendar/page.tsx",
          "ui/src/components",
        ],
        [
          "Start with a minimal editor or filter panel rather than a fully separate dashboard.",
          "Show enough state to confirm what categories are mapped and whether sync is active.",
        ],
        "medium",
      ),
    );
  }

  if (matchesAny(buildSearchText(request), ["settings", "preference", "configure"])) {
    changes.push(
      createChange(
        "Add settings-level persistence controls",
        "Expose configuration where users already expect integration or preference management.",
        [
          "ui/src/app/settings/page.tsx",
          "ui/src/app/api/settings/route.ts",
          "ui/src/lib/server/store.ts",
        ],
        [
          "Prefer an existing settings surface before creating a new global preferences page.",
        ],
        "low",
      ),
    );
  }

  return changes;
}

function buildAutomationJobs(request: BuilderBuildRequest, impactedSystems: BuilderImpactedSystem[]) {
  const text = buildSearchText(request);
  const changes: BuilderPlanChange[] = [];

  if (matchesAny(text, ["sync", "calendar", "ynab", "refresh", "job"])) {
    changes.push(
      createChange(
        "Decide whether the feature runs on-demand, on schedule, or both",
        "If the feature syncs YNAB-derived categories into calendar state, reuse the existing money-calendar sync path and expose manual refresh first.",
        [
          "ui/src/app/api/money-calendar-sync/route.ts",
          "services/money_calendar_sync.py",
          "scripts/run_ynab_sync.sh",
        ],
        [
          "Support a manual trigger before introducing scheduled automation.",
          "Persist enough summary status to show when the last sync succeeded or failed.",
        ],
        "medium",
      ),
    );
  }

  if (impactedSystems.some((item) => item.key === "automation")) {
    changes.push(
      createChange(
        "Align background execution with existing patterns",
        "Use a Next cron route for short app-native jobs and keep Python-script execution for integration-heavy work that already depends on Python clients.",
        [
          "ui/src/app/api/reminders/process/route.ts",
          "ui/vercel.json",
          "scripts/",
        ],
        [
          "Avoid introducing a new queue system in the first cut unless the feature clearly needs one.",
        ],
        "low",
      ),
    );
  }

  return changes;
}

function buildImplementationPlan(
  impactedSystems: BuilderImpactedSystem[],
  dataModelChanges: BuilderPlanChange[],
  apiServiceChanges: BuilderPlanChange[],
  uiChanges: BuilderPlanChange[],
  automationJobs: BuilderPlanChange[],
): BuilderImplementationStep[] {
  const steps: BuilderImplementationStep[] = [
    {
      order: 1,
      title: "Lock the shared contracts",
      summary: "Define or update the typed request, response, and feature-specific data contracts before touching routes or UI surfaces.",
      touchedAreas: [
        "ui/src/lib/types.ts",
        "ui/src/lib/server/validators.ts",
      ],
      dependsOn: [],
    },
    {
      order: 2,
      title: "Implement the core service workflow",
      summary: "Add or extend the server-side service that owns normalization, orchestration, and integration boundaries for the feature.",
      touchedAreas: apiServiceChanges.flatMap((change) => change.touchedAreas).filter((path) => path.includes("ui/src/lib/server")),
      dependsOn: ["Lock the shared contracts"],
    },
    {
      order: 3,
      title: "Expose the API boundary",
      summary: "Wire the feature through a thin route handler that validates input and delegates to the domain service.",
      touchedAreas: apiServiceChanges.flatMap((change) => change.touchedAreas).filter((path) => path.includes("ui/src/app/api")),
      dependsOn: ["Implement the core service workflow"],
    },
  ];

  if (dataModelChanges.length > 0) {
    steps.splice(1, 0, {
      order: 2,
      title: "Add durable state support",
      summary: "Introduce additive schema or settings changes through the shared persistence boundary before the feature depends on saved state.",
      touchedAreas: dataModelChanges.flatMap((change) => change.touchedAreas),
      dependsOn: ["Lock the shared contracts"],
    });
  }

  if (uiChanges.length > 0) {
    steps.push({
      order: steps.length + 1,
      title: "Add the smallest useful UI",
      summary: "Expose the workflow through an existing page or focused UI surface after the API and service contracts are stable.",
      touchedAreas: uiChanges.flatMap((change) => change.touchedAreas),
      dependsOn: ["Expose the API boundary"],
    });
  }

  if (automationJobs.length > 0 || impactedSystems.some((item) => item.key === "automation")) {
    steps.push({
      order: steps.length + 1,
      title: "Add sync or job execution hooks",
      summary: "Layer on on-demand or scheduled execution only after the base workflow works end-to-end.",
      touchedAreas: automationJobs.flatMap((change) => change.touchedAreas),
      dependsOn: ["Implement the core service workflow"],
    });
  }

  return steps.map((step, index) => ({
    ...step,
    order: index + 1,
  }));
}

function determineTaskAction(path: string): BuilderFileTask["action"] {
  if (path.endsWith("/")) {
    return "review";
  }

  if (path.includes("types.ts") || path.includes("validators.ts") || path.includes("/api/") || path.includes("/components") || path.includes("/app/")) {
    return "update";
  }

  return "review";
}

function buildFileLevelTaskList(
  request: BuilderBuildRequest,
  dataModelChanges: BuilderPlanChange[],
  apiServiceChanges: BuilderPlanChange[],
  uiChanges: BuilderPlanChange[],
  automationJobs: BuilderPlanChange[],
): BuilderFileTask[] {
  const tasks = new Map<string, BuilderFileTask>();
  const addTask = (path: string, summary: string) => {
    if (!path.includes(".") || tasks.has(path)) {
      return;
    }

    tasks.set(path, {
      path,
      action: determineTaskAction(path),
      summary,
    });
  };

  dataModelChanges.forEach((change) => {
    change.touchedAreas.forEach((path) => addTask(path, `Apply data model work for ${request.title || "the feature"}: ${change.title}.`));
  });
  apiServiceChanges.forEach((change) => {
    change.touchedAreas.forEach((path) => addTask(path, `Apply API or service work for ${request.title || "the feature"}: ${change.title}.`));
  });
  uiChanges.forEach((change) => {
    change.touchedAreas.forEach((path) => addTask(path, `Apply UI work for ${request.title || "the feature"}: ${change.title}.`));
  });
  automationJobs.forEach((change) => {
    change.touchedAreas.forEach((path) => addTask(path, `Apply automation or sync work for ${request.title || "the feature"}: ${change.title}.`));
  });

  return Array.from(tasks.values());
}

function buildRisksEdgeCases(impactedSystems: BuilderImpactedSystem[]): BuilderPlanIssue[] {
  const issues: BuilderPlanIssue[] = [
    createIssue(
      "risk",
      "Parallel architecture drift",
      "A feature can accidentally split its logic between the maintained Next.js app and the older Python orchestration path.",
      "Keep the app-facing orchestration in ui/src/lib/server and treat Python as an integration detail where it already exists.",
    ),
    createIssue(
      "risk",
      "Persistence fragmentation",
      "New feature state can become hard to migrate if it bypasses the shared persistence adapter and writes one-off files.",
      "Use the existing persistence and store boundaries for durable state.",
    ),
    createIssue(
      "edge_case",
      "Underspecified requests",
      "Some feature requests will not define storage, UI, or automation expectations clearly enough on the first pass.",
      "Return explicit assumptions and additive first-cut plans rather than blocking on perfect detail.",
    ),
    createIssue(
      "edge_case",
      "Provider failure or unavailability",
      "Future model-backed planning should still return a usable structure when the chosen provider is down.",
      "Keep deterministic fallback planning in place and log provider failures.",
    ),
  ];

  if (impactedSystems.some((item) => item.key === "python-bridge")) {
    issues.push(
      createIssue(
        "risk",
        "Bridge-specific failure modes",
        "Python bridge scripts may fail independently from the Next.js API surface due to credential, environment, or local runtime issues.",
        "Log bridge failures clearly and keep the app-facing service contract stable even when integration calls fail.",
      ),
    );
  }

  if (impactedSystems.some((item) => item.key === "money") && impactedSystems.some((item) => item.key === "calendar")) {
    issues.push(
      createIssue(
        "edge_case",
        "Duplicate or stale synced events",
        "A money-to-calendar feature can create duplicates or stale category entries if it does not reconcile updates idempotently.",
        "Store stable external identifiers and design sync updates to be repeatable.",
      ),
    );
  }

  return issues;
}

function buildTestPlan(impactedSystems: BuilderImpactedSystem[]): BuilderPlanTestCase[] {
  const tests: BuilderPlanTestCase[] = [
    {
      layer: "unit",
      area: "Planning or feature service",
      scenario: "Verify the service normalizes input and produces the expected structured result for representative feature requests.",
    },
    {
      layer: "integration",
      area: "API boundary",
      scenario: "POST a valid request and confirm the route returns the structured plan shape with consistent error handling.",
    },
    {
      layer: "manual",
      area: "Developer workflow",
      scenario: "Use the generated Codex prompt on a real feature request and confirm it is specific enough to guide implementation.",
    },
  ];

  if (impactedSystems.some((item) => item.key === "money") && impactedSystems.some((item) => item.key === "calendar")) {
    tests.push({
      layer: "integration",
      area: "Money-calendar sync path",
      scenario: "Verify YNAB-derived category data maps cleanly into calendar-facing output without duplicate or stale entries.",
    });
  }

  return tests;
}

function buildAcceptanceCriteria(request: BuilderBuildRequest, impactedSystems: BuilderImpactedSystem[]) {
  const criteria = [
    `The feature request "${request.title}" is converted into a structured build plan using the canonical Builder Agent output shape.`,
    "The plan identifies concrete existing modules to extend instead of inventing a parallel architecture.",
    "The plan includes implementation steps, file-level tasks, risks, tests, acceptance criteria, and a Codex-ready prompt.",
    "The planning flow remains provider-agnostic and still works without live model connectivity.",
  ];

  if (impactedSystems.some((item) => item.key === "money") && impactedSystems.some((item) => item.key === "calendar")) {
    criteria.push("The plan explicitly covers how YNAB data reaches calendar behavior through existing service or bridge boundaries.");
  }

  return criteria;
}

export function createDeterministicBuilderPlan(
  input: BuilderBuildRequest,
  notes: string[] = [],
  repoInspection?: RepoInspectorOutput,
): BuilderBuildPlan {
  const normalized = normalizeRequest(input);
  const titledRequest = {
    ...normalized,
    title: inferRequestTitle(normalized),
  };
  const systemsImpacted = detectImpactedSystems(titledRequest);
  const goal = `Convert ${titledRequest.title} into an implementation-ready Jarbis feature plan that identifies the right service boundaries, UI touchpoints, data changes, automation needs, and test coverage without creating a parallel architecture.`;
  const dataModelChanges = buildDataModelChanges(titledRequest, systemsImpacted);
  const apiServiceChanges = buildApiServiceChanges(titledRequest, systemsImpacted);
  const uiChanges = buildUiChanges(titledRequest, systemsImpacted);
  const automationJobs = buildAutomationJobs(titledRequest, systemsImpacted);
  const implementationPlan = buildImplementationPlan(
    systemsImpacted,
    dataModelChanges,
    apiServiceChanges,
    uiChanges,
    automationJobs,
  );
  const fileLevelTaskList = buildFileLevelTaskList(
    titledRequest,
    dataModelChanges,
    apiServiceChanges,
    uiChanges,
    automationJobs,
  );

  const draftPlan: BuilderBuildPlan = {
    featureRequest: titledRequest,
    goal,
    systemsImpacted,
    reuseOpportunities: buildReuseOpportunities(titledRequest, systemsImpacted),
    proposedArchitecture: buildProposedArchitecture(titledRequest, systemsImpacted),
    dataModelChanges,
    apiServiceChanges,
    uiChanges,
    automationJobs,
    implementationPlan,
    fileLevelTaskList,
    risksEdgeCases: buildRisksEdgeCases(systemsImpacted),
    testPlan: buildTestPlan(systemsImpacted),
    acceptanceCriteria: buildAcceptanceCriteria(titledRequest, systemsImpacted),
    codexPrompt: "",
    metadata: {
      generatedAt: nowIso(),
      provider: "fallback",
      model: "deterministic-repo-template",
      promptVersion: BUILDER_AGENT_PROMPT_VERSION,
      usedFallback: true,
      notes,
    },
    extensions: repoInspection
      ? {
          repoInspection,
        }
      : undefined,
  };

  const plan = {
    ...draftPlan,
    qaChecklist: generateBuilderQaChecklist(draftPlan),
    documentationNotes: generateBuilderDocumentationNotes(draftPlan),
    codexPrompt: generateCodexImplementationPrompt(draftPlan),
  };
  const validation = validateBuilderPlanOutput(plan);

  if (!validation.ok) {
    throw new Error(`Deterministic builder plan generation produced an invalid plan: ${validation.error}`);
  }

  return validation.value;
}

export async function generateBuilderPlan(
  input: BuilderBuildRequest,
  options?: GenerateBuilderPlanOptions,
): Promise<BuilderBuildPlan> {
  const logger = options?.logger || createBuilderLogger();
  const request = normalizeRequest(input);

  logger.info("Generating builder plan.", {
    title: request.title || inferRequestTitle(request),
  });

  try {
    const settings = options?.settings || (await getResolvedSettings());
    let repoInspection: RepoInspectorOutput | undefined;

    try {
      repoInspection = await inspectRepository();
    } catch (error) {
      logger.warn("Repo inspection failed; continuing without repository summary context.", {
        error: error instanceof Error ? error.message : "Unknown repo inspection error",
      });
    }

    const fallbackPlan = createDeterministicBuilderPlan(request, [], repoInspection);
    const resolvedProvider = await resolveBuilderPlanProvider({
      settings,
      explicitProvider: options?.provider,
      registry: options?.providerRegistry,
      logger,
    });

    const systemPrompt = getBuilderAgentSystemPrompt();
    const userPrompt = buildBuilderAgentUserPrompt(request, repoInspection);
    const providerResult = await resolvedProvider.activeProvider.generatePlan({
      request,
      settings,
      repoInspection,
      systemPrompt,
      userPrompt,
      fallbackPlan,
    });

    const validatedProviderPlan = validateBuilderPlanOutput(providerResult.plan);
    if (!validatedProviderPlan.ok) {
      logger.warn("Builder provider returned an invalid plan; falling back.", {
        provider: providerResult.provider,
        error: validatedProviderPlan.error,
        requestedProvider: resolvedProvider.requestedProvider,
      });
      return createDeterministicBuilderPlan(request, [
        `Provider ${providerResult.provider} returned an invalid build plan.`,
        validatedProviderPlan.error,
        ...resolvedProvider.notes,
        ...(providerResult.notes || []),
      ], repoInspection);
    }

    return {
      ...validatedProviderPlan.value,
      qaChecklist: validatedProviderPlan.value.qaChecklist || generateBuilderQaChecklist(validatedProviderPlan.value),
      documentationNotes: validatedProviderPlan.value.documentationNotes || generateBuilderDocumentationNotes(validatedProviderPlan.value),
      metadata: {
        ...validatedProviderPlan.value.metadata,
        generatedAt: validatedProviderPlan.value.metadata.generatedAt || nowIso(),
        provider: providerResult.provider,
        model: providerResult.model,
        promptVersion: validatedProviderPlan.value.metadata.promptVersion || BUILDER_AGENT_PROMPT_VERSION,
        usedFallback: validatedProviderPlan.value.metadata.usedFallback,
        notes: validatedProviderPlan.value.metadata.notes.length > 0
          ? validatedProviderPlan.value.metadata.notes
          : [...resolvedProvider.notes, ...(providerResult.notes || [])],
      },
      extensions: {
        ...(validatedProviderPlan.value.extensions || {}),
        repoInspection,
        builderProvider: {
          requestedProvider: resolvedProvider.requestedProvider,
          activeProvider: providerResult.provider,
          fallbackProvider: resolvedProvider.fallbackProvider,
          source: resolvedProvider.source,
        },
      },
    };
  } catch (error) {
    logger.error("Builder plan generation failed; returning deterministic plan.", {
      error: error instanceof Error ? error.message : "Unknown error",
    });
    return createDeterministicBuilderPlan(request, [
      error instanceof Error ? error.message : "Unknown builder planning error.",
    ]);
  }
}
