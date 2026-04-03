import type {
  BuilderBuildPlan,
  BuilderCodexPromptVariant,
  BuilderPlanChange,
  BuilderStoredPlan,
} from "@/lib/types";

type BuilderCodexPromptTemplate = {
  label: string;
  summary: string;
  focusAreas: string[];
  instructions: string[];
};

type BuilderCodexPromptSource = BuilderBuildPlan | BuilderStoredPlan;

const BASE_REPOSITORY_CONSTRAINTS = [
  "Inspect the repository and the relevant files before editing; do not assume architecture details.",
  "Follow existing Jarbis patterns for route handlers, server services, storage access, and UI pages/components.",
  "Make incremental changes instead of broad rewrites or parallel systems.",
  "Preserve unrelated behavior and avoid changing files that do not need to move for this feature.",
  "Update validation, storage, and documentation when the feature changes those contracts.",
] as const;

export const BUILDER_CODEX_PROMPT_TEMPLATES: Record<BuilderCodexPromptVariant, BuilderCodexPromptTemplate> = {
  implementation: {
    label: "Implementation",
    summary: "Balanced full-stack implementation prompt for the default Builder workflow.",
    focusAreas: [
      "Shared contracts and validation",
      "API and server service updates",
      "UI work",
      "Tests and docs",
    ],
    instructions: [
      "Implement the smallest complete slice that satisfies the stored plan.",
      "Reuse existing route/service/storage patterns rather than creating a new abstraction tree.",
      "Carry the work through code changes, verification, and a concise implementation summary.",
    ],
  },
  backend: {
    label: "Backend",
    summary: "Biases the prompt toward storage, route handlers, services, validation, and data flow.",
    focusAreas: [
      "Schema and persistence updates",
      "Route and service changes",
      "Validation and error handling",
      "Backend tests",
    ],
    instructions: [
      "Prioritize storage, route, service, and validation work first.",
      "Keep UI edits minimal unless they are required to unblock the backend flow.",
      "Call out any follow-up client work explicitly instead of overreaching the backend slice.",
    ],
  },
  frontend: {
    label: "Frontend",
    summary: "Biases the prompt toward page/client-component work, interaction states, and UX polish.",
    focusAreas: [
      "Page and client-component updates",
      "Loading, empty, and error states",
      "Display of plan data and user actions",
      "Frontend QA coverage",
    ],
    instructions: [
      "Inspect the current app shell and page primitives before editing UI code.",
      "Preserve the established visual language and keep the interaction flow practical.",
      "Treat backend or schema work as dependencies to integrate with, not as a reason to rewrite the UI architecture.",
    ],
  },
  migration: {
    label: "Migration",
    summary: "Biases the prompt toward data shape changes, migrations, env/config, and rollout safety.",
    focusAreas: [
      "Schema changes and data migrations",
      "Environment and config updates",
      "Backward compatibility",
      "Docs and rollout notes",
    ],
    instructions: [
      "Prioritize additive schema changes and safe migration paths over idealized redesigns.",
      "Update migration/config/docs together so operators can apply the change confidently.",
      "Call out any manual migration or data backfill steps explicitly.",
    ],
  },
  bugfix: {
    label: "Bug Fix",
    summary: "Biases the prompt toward isolating root cause, applying the smallest fix, and adding regression coverage.",
    focusAreas: [
      "Root-cause analysis",
      "Minimal code changes",
      "Regression tests",
      "Risk containment",
    ],
    instructions: [
      "Inspect the affected code path and identify the likely root cause before editing.",
      "Prefer the smallest safe fix that restores the expected behavior.",
      "Add or update regression coverage for the specific failure mode.",
    ],
  },
};

function isStoredPlan(plan: BuilderCodexPromptSource): plan is BuilderStoredPlan {
  return "planPayload" in plan;
}

function getPlanPayload(plan: BuilderCodexPromptSource) {
  return isStoredPlan(plan) ? plan.planPayload : plan;
}

function getLikelyFiles(plan: BuilderBuildPlan) {
  const files = new Set<string>();

  plan.fileLevelTaskList.forEach((task) => {
    if (task.path.trim()) {
      files.add(task.path.trim());
    }
  });

  const allChangeGroups: BuilderPlanChange[][] = [
    plan.dataModelChanges,
    plan.apiServiceChanges,
    plan.uiChanges,
    plan.automationJobs,
  ];

  allChangeGroups.forEach((group) => {
    group.forEach((change) => {
      change.touchedAreas.forEach((path) => {
        const trimmed = path.trim();
        if (trimmed.includes(".")) {
          files.add(trimmed);
        }
      });
    });
  });

  return Array.from(files);
}

function inferDocumentationFiles(plan: BuilderBuildPlan) {
  const docs = new Set<string>();
  const likelyFiles = getLikelyFiles(plan);

  likelyFiles.forEach((path) => {
    if (path.endsWith("README.md") || path.endsWith(".md")) {
      docs.add(path);
    }
    if (path.endsWith(".env.example")) {
      docs.add(path);
    }
  });

  if (plan.dataModelChanges.length > 0 || plan.automationJobs.length > 0) {
    docs.add("README.md");
  }

  if (plan.dataModelChanges.length > 0 || plan.systemsImpacted.some((item) => item.key === "persistence")) {
    docs.add(".env.example");
  }

  if (plan.systemsImpacted.some((item) => item.key === "python-bridge")) {
    docs.add("pocketbase/README.md");
  }

  return Array.from(docs);
}

function renderChanges(title: string, changes: BuilderPlanChange[], emptyMessage: string) {
  const lines = [title];
  if (changes.length === 0) {
    lines.push(`- ${emptyMessage}`);
    return lines;
  }

  changes.forEach((change) => {
    lines.push(`- ${change.title}: ${change.summary}`);
    change.details.forEach((detail) => lines.push(`  - ${detail}`));
    if (change.touchedAreas.length > 0) {
      lines.push(`  - Likely areas: ${change.touchedAreas.join(", ")}`);
    }
  });

  return lines;
}

function renderTests(plan: BuilderBuildPlan) {
  return [
    "Tests to add or run:",
    ...plan.testPlan.map((test) => `- [${test.layer}] ${test.area}: ${test.scenario}`),
  ];
}

function renderDocumentationUpdates(plan: BuilderBuildPlan) {
  const docs = inferDocumentationFiles(plan);
  return [
    "Documentation updates:",
    ...(docs.length > 0
      ? docs.map((file) => `- Review or update ${file} if this feature changes behavior, setup, migrations, or environment requirements.`)
      : ["- Review README.md or related docs if the implementation changes setup or operator workflows."]),
  ];
}

export function generateCodexImplementationPrompt(
  source: BuilderCodexPromptSource,
  options?: {
    variant?: BuilderCodexPromptVariant;
  },
) {
  const variant = options?.variant || "implementation";
  const template = BUILDER_CODEX_PROMPT_TEMPLATES[variant];
  const plan = getPlanPayload(source);
  const likelyFiles = getLikelyFiles(plan);

  return [
    "You are working inside the Jarbis codebase.",
    "",
    `Prompt variant: ${template.label}`,
    template.summary,
    "",
    "Feature goal:",
    plan.goal,
    "",
    "Repository constraints:",
    ...BASE_REPOSITORY_CONSTRAINTS.map((item) => `- ${item}`),
    "",
    "Variant-specific instructions:",
    ...template.instructions.map((item) => `- ${item}`),
    "",
    "Focus areas:",
    ...template.focusAreas.map((item) => `- ${item}`),
    "",
    "Likely files to inspect and change:",
    ...(likelyFiles.length > 0
      ? likelyFiles.map((file) => `- ${file}`)
      : ["- Inspect the impacted modules called out in the plan before choosing exact file changes."]),
    "",
    "Systems impacted:",
    ...plan.systemsImpacted.map((system) => `- ${system.label}: ${system.existingModules.join(", ")}`),
    "",
    "Reuse opportunities:",
    ...plan.reuseOpportunities.map((item) => `- ${item.title}: ${item.sourceFiles.join(", ")}`),
    "",
    ...renderChanges("Schema changes:", plan.dataModelChanges, "No schema changes are expected."),
    "",
    ...renderChanges("Route and service updates:", plan.apiServiceChanges, "No route or service updates are expected."),
    "",
    ...renderChanges("UI updates:", plan.uiChanges, "No UI changes are expected."),
    "",
    ...renderChanges("Automation or job updates:", plan.automationJobs, "No automation or background-job changes are expected."),
    "",
    "Implementation steps:",
    ...plan.implementationPlan.map((step) => `- ${step.order}. ${step.title}: ${step.summary}`),
    "",
    "File-level task list:",
    ...plan.fileLevelTaskList.map((task) => `- [${task.action}] ${task.path}: ${task.summary}`),
    "",
    "Risks and edge cases:",
    ...plan.risksEdgeCases.map((issue) => `- [${issue.type}] ${issue.title}: ${issue.description}`),
    "",
    ...renderTests(plan),
    "",
    ...renderDocumentationUpdates(plan),
    "",
    "Acceptance criteria:",
    ...plan.acceptanceCriteria.map((criterion) => `- ${criterion}`),
    "",
    "Implementation guidance:",
    "- Inspect the repo first, then update only the files needed for the current slice.",
    "- Prefer incremental edits and keep the implementation aligned with existing Jarbis architecture.",
    "- If the work spans multiple layers, land it in a logical sequence instead of rewriting everything at once.",
    "- Finish by running the relevant verification steps and summarizing what changed, what was tested, and any follow-up work.",
  ].join("\n");
}

export function getCodexPromptTemplate(variant: BuilderCodexPromptVariant) {
  return BUILDER_CODEX_PROMPT_TEMPLATES[variant];
}

export function listCodexPromptTemplates() {
  return BUILDER_CODEX_PROMPT_TEMPLATES;
}
