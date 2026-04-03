import type {
  BuilderBuildPlan,
  BuilderDocumentationNotes,
  BuilderPlanChange,
} from "@/lib/types";

type BuilderDocumentationSource = Pick<
  BuilderBuildPlan,
  | "featureRequest"
  | "goal"
  | "systemsImpacted"
  | "dataModelChanges"
  | "apiServiceChanges"
  | "uiChanges"
  | "automationJobs"
  | "implementationPlan"
  | "fileLevelTaskList"
  | "risksEdgeCases"
  | "testPlan"
>;

function uniqueItems(items: string[]) {
  return Array.from(new Set(items.map((item) => item.trim()).filter(Boolean)));
}

function inferEnvVars(plan: BuilderDocumentationSource) {
  const text = [
    plan.featureRequest.title,
    plan.featureRequest.featureRequest,
    plan.featureRequest.context,
    ...plan.featureRequest.constraints,
  ].join(" ").toLowerCase();

  const envVars: string[] = [];

  if (text.includes("ollama")) {
    envVars.push("OLLAMA_BASE_URL");
  }

  if (text.includes("openai")) {
    envVars.push("OPENAI_API_KEY");
  }

  if (text.includes("pocketbase") || plan.systemsImpacted.some((system) => system.key === "persistence")) {
    envVars.push("POCKETBASE_URL");
  }

  if (text.includes("google") || plan.systemsImpacted.some((system) => system.key === "python-bridge")) {
    envVars.push("GOOGLE_CALENDAR_CREDENTIALS_PATH");
  }

  if (text.includes("ynab") || plan.systemsImpacted.some((system) => system.key === "money")) {
    envVars.push("YNAB_ACCESS_TOKEN");
  }

  return uniqueItems(envVars);
}

function routeLikePaths(changes: BuilderPlanChange[]) {
  return uniqueItems(
    changes
      .flatMap((change) => change.touchedAreas)
      .filter((path) => path.includes("/api/") || path.endsWith("/route.ts") || path === "ui/src/app/api"),
  );
}

function pageLikePaths(changes: BuilderPlanChange[]) {
  return uniqueItems(
    changes
      .flatMap((change) => change.touchedAreas)
      .filter((path) =>
        path.endsWith("/page.tsx")
        || path.includes("/components")
        || path.includes("ui/src/app"),
      ),
  );
}

function inferCollectionsModels(plan: BuilderDocumentationSource) {
  const touched = [
    ...plan.dataModelChanges.flatMap((change) => change.touchedAreas),
    ...plan.fileLevelTaskList.map((task) => task.path),
  ];

  const inferred: string[] = [];

  if (touched.some((path) => path.includes("pocketbase/migrations"))) {
    inferred.push("PocketBase collection updates from new migrations.");
  }

  if (touched.some((path) => path.includes("types.ts"))) {
    inferred.push("Shared TypeScript domain types in ui/src/lib/types.ts.");
  }

  if (touched.some((path) => path.includes("store.ts") || path.includes("persistence.ts"))) {
    inferred.push("Persisted JSON or PocketBase-backed application records.");
  }

  return uniqueItems(inferred);
}

function inferSetupMigrationSteps(plan: BuilderDocumentationSource) {
  const steps = [
    "Pull the latest code and install dependencies if your local workspace is behind.",
    ...plan.dataModelChanges.map((change) => `Apply data model work for: ${change.title}.`),
    ...plan.automationJobs.map((change) => `Review automation setup for: ${change.title}.`),
  ];

  if (plan.systemsImpacted.some((system) => system.key === "persistence")) {
    steps.push("Confirm the local storage mode or PocketBase configuration is available before exercising the feature.");
  }

  if (plan.systemsImpacted.some((system) => system.key === "python-bridge")) {
    steps.push("Verify the Python bridge dependencies and integration credentials are present before testing live sync paths.");
  }

  return uniqueItems(steps);
}

function inferLocalTestingSteps(plan: BuilderDocumentationSource) {
  const steps = [
    "Run `npm run lint` in `ui/`.",
    "Run `npm run build` in `ui/`.",
    ...plan.testPlan.map((test) => `${test.layer}: ${test.area} - ${test.scenario}`),
  ];

  if (plan.systemsImpacted.some((system) => system.key === "money")) {
    steps.push("Exercise the finance-related flow with representative local data before testing against live integrations.");
  }

  if (plan.uiChanges.length > 0) {
    steps.push("Open the affected page in the local app and verify loading, empty, success, and error states manually.");
  }

  return uniqueItems(steps);
}

function inferKnownLimitations(plan: BuilderDocumentationSource) {
  const limitations = [
    ...plan.risksEdgeCases.map((issue) => issue.title),
    "The first generated docs note is a structured implementation summary, not a fully curated README section.",
  ];

  if (plan.systemsImpacted.some((system) => system.key === "python-bridge")) {
    limitations.push("Live integration behavior may still depend on local Python bridge setup.");
  }

  if (plan.systemsImpacted.some((system) => system.key === "automation")) {
    limitations.push("Automation behavior may require follow-up deployment-specific scheduling validation.");
  }

  return uniqueItems(limitations);
}

export function generateBuilderDocumentationNotes(plan: BuilderDocumentationSource): BuilderDocumentationNotes {
  return {
    summary: `Implementation notes for ${plan.featureRequest.title}, intended to be pasted into README updates or internal rollout docs after the feature lands.`,
    whatFeatureWasAdded: `${plan.featureRequest.title}: ${plan.goal}`,
    newEnvVars: inferEnvVars(plan),
    setupMigrationSteps: inferSetupMigrationSteps(plan),
    newRoutesEndpoints: routeLikePaths(plan.apiServiceChanges),
    newPagesViews: pageLikePaths(plan.uiChanges),
    newCollectionsModels: inferCollectionsModels(plan),
    localTestingSteps: inferLocalTestingSteps(plan),
    knownLimitations: inferKnownLimitations(plan),
  };
}

function renderList(items: string[], emptyMessage: string) {
  return items.length > 0 ? items.map((item) => `- ${item}`) : [`- ${emptyMessage}`];
}

export function serializeBuilderDocumentationNotesToMarkdown(notes: BuilderDocumentationNotes) {
  return [
    "## Implementation Notes",
    notes.summary,
    "",
    "### What Feature Was Added",
    notes.whatFeatureWasAdded,
    "",
    "### New Env Vars",
    ...renderList(notes.newEnvVars, "No new env vars identified from the current plan."),
    "",
    "### Setup / Migration Steps",
    ...renderList(notes.setupMigrationSteps, "No additional setup or migration steps identified."),
    "",
    "### New Routes / Endpoints",
    ...renderList(notes.newRoutesEndpoints, "No new route or endpoint changes identified."),
    "",
    "### New Pages / Views",
    ...renderList(notes.newPagesViews, "No new page or view changes identified."),
    "",
    "### New Collections / Models",
    ...renderList(notes.newCollectionsModels, "No new collections or models identified."),
    "",
    "### How To Test Locally",
    ...renderList(notes.localTestingSteps, "No local testing steps identified."),
    "",
    "### Known Limitations",
    ...renderList(notes.knownLimitations, "No known limitations captured yet."),
  ].join("\n");
}

