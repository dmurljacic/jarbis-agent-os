import type {
  BuilderBuildPlan,
  BuilderImpactedSystem,
  BuilderPlanChange,
  BuilderQaChecklist,
  BuilderQaChecklistSection,
  BuilderQaChecklistSectionKey,
} from "@/lib/types";

export const BUILDER_QA_CHECKLIST_SECTIONS: Array<{
  key: BuilderQaChecklistSectionKey;
  title: string;
}> = [
  { key: "happy_path_tests", title: "Happy-Path Tests" },
  { key: "error_path_tests", title: "Error-Path Tests" },
  { key: "edge_cases", title: "Edge Cases" },
  { key: "data_validation_checks", title: "Data Validation Checks" },
  { key: "ui_checks", title: "UI Checks" },
  { key: "integration_checks", title: "Integration Checks" },
  { key: "logging_checks", title: "Logging Checks" },
  { key: "rollback_fallback_checks", title: "Rollback / Fallback Checks" },
];

export const BUILDER_QA_CHECKLIST_SECTION_KEYS = BUILDER_QA_CHECKLIST_SECTIONS.map((section) => section.key);

type BuilderQaChecklistSource = Pick<
  BuilderBuildPlan,
  | "featureRequest"
  | "goal"
  | "systemsImpacted"
  | "dataModelChanges"
  | "apiServiceChanges"
  | "uiChanges"
  | "automationJobs"
  | "fileLevelTaskList"
  | "risksEdgeCases"
  | "testPlan"
  | "acceptanceCriteria"
>;

function uniqueItems(items: string[]) {
  return Array.from(new Set(items.map((item) => item.trim()).filter(Boolean)));
}

function sectionTitleFor(key: BuilderQaChecklistSectionKey) {
  return BUILDER_QA_CHECKLIST_SECTIONS.find((section) => section.key === key)?.title || key;
}

function firstTouchedArea(changes: BuilderPlanChange[]) {
  return changes.flatMap((change) => change.touchedAreas).find(Boolean);
}

function hasImpactedSystem(systems: BuilderImpactedSystem[], key: string) {
  return systems.some((system) => system.key === key);
}

function createSection(key: BuilderQaChecklistSectionKey, items: string[]): BuilderQaChecklistSection {
  return {
    key,
    title: sectionTitleFor(key),
    items: uniqueItems(items),
  };
}

export function generateBuilderQaChecklist(plan: BuilderQaChecklistSource): BuilderQaChecklist {
  const hasPersistence = hasImpactedSystem(plan.systemsImpacted, "persistence");
  const hasMoney = hasImpactedSystem(plan.systemsImpacted, "money");
  const hasCalendar = hasImpactedSystem(plan.systemsImpacted, "calendar");
  const hasPythonBridge = hasImpactedSystem(plan.systemsImpacted, "python-bridge");
  const hasAutomation = hasImpactedSystem(plan.systemsImpacted, "automation") || plan.automationJobs.length > 0;
  const primaryApiArea = firstTouchedArea(plan.apiServiceChanges) || "ui/src/app/api";
  const primaryUiArea = firstTouchedArea(plan.uiChanges) || "ui/src/app";
  const primaryDataArea = firstTouchedArea(plan.dataModelChanges) || "ui/src/lib/server/store.ts";

  const sections = [
    createSection("happy_path_tests", [
      `Submit or execute the core "${plan.featureRequest.title}" workflow and confirm the main success path matches the stated goal: ${plan.goal}`,
      `Verify the primary route or service change works end-to-end through ${primaryApiArea} without manual data repair.`,
      plan.uiChanges.length > 0
        ? `Open the feature UI in ${primaryUiArea} and confirm the happy-path interaction completes with clear success feedback.`
        : "",
      hasAutomation
        ? "Run the manual or scheduled automation trigger once and confirm the expected downstream state is created exactly once."
        : "",
    ]),
    createSection("error_path_tests", [
      "Send invalid or incomplete input and confirm the route returns a friendly validation error instead of a generic failure.",
      hasPersistence
        ? "Simulate a storage write failure and confirm the feature returns a safe error without leaving partially-written state behind."
        : "",
      hasPythonBridge || hasMoney || hasCalendar
        ? "Disable or misconfigure the relevant integration and confirm the feature reports the failure clearly while preserving existing confirmed data."
        : "",
    ]),
    createSection("edge_cases", [
      ...plan.risksEdgeCases.map((issue) => `${issue.title}: ${issue.description}`),
      hasMoney && hasCalendar
        ? "Repeat the sync or generation flow to confirm duplicate placeholders or stale finance-derived calendar entries are not created."
        : "",
      plan.fileLevelTaskList.length > 0
        ? "Run the feature with existing stored state and with no prior state to confirm both first-run and repeat-run behavior stay stable."
        : "",
    ]),
    createSection("data_validation_checks", [
      plan.dataModelChanges.length > 0
        ? `Verify additive schema or document updates persist and reload correctly through ${primaryDataArea}.`
        : "Confirm request payload normalization trims and rejects invalid values before they reach business logic.",
      "Check required fields, enums, and free-text fields for invalid, empty, and extra-long input.",
      hasPersistence
        ? "Confirm older stored records without the new fields still load safely with sensible defaults."
        : "",
    ]),
    createSection("ui_checks", [
      "Verify loading, empty, success, and error states are all visible and readable in the affected UI surface.",
      plan.uiChanges.length > 0
        ? `Check the updated UI in ${primaryUiArea} for disabled states, clear labels, and practical spacing on desktop and mobile widths.`
        : "",
      "Confirm copy actions, refresh actions, and any status badges remain accurate after repeated user interactions.",
    ]),
    createSection("integration_checks", [
      hasMoney ? "Confirm YNAB-backed reads do not silently overwrite confirmed budget or transaction data." : "",
      hasCalendar ? "Confirm personal calendar data is treated as read-only context unless the feature explicitly enables write behavior." : "",
      hasPythonBridge
        ? "Verify bridge-based integration failures surface clearly in the app-facing flow and do not leak Python-specific internals to the UI."
        : "",
      hasAutomation
        ? "Confirm integrations can be toggled off cleanly and that disabled integrations skip external calls without crashing the feature."
        : "Confirm integration toggles or disabled-provider states leave the feature in a safe local-only mode when applicable.",
    ]),
    createSection("logging_checks", [
      "Confirm request start, success, and failure paths emit useful logs with enough context to trace the feature run.",
      "Review logs to ensure secrets, tokens, raw credentials, and sensitive user content are not printed.",
      hasAutomation ? "Confirm automation or sync failures are logged with enough detail to distinguish route, storage, and integration issues." : "",
    ]),
    createSection("rollback_fallback_checks", [
      "Disable the feature flag or entry surface if one exists and confirm the rest of the Builder workflow still loads safely.",
      "Confirm failed plan generation or downstream writes leave the last known-good stored plan and request data intact.",
      "Verify deterministic or local fallback behavior still produces a usable result when live model or provider routing is unavailable.",
    ]),
  ].filter((section) => section.items.length > 0);

  return {
    summary: `Manual-first QA checklist for ${plan.featureRequest.title} covering core flows, validation, UI behavior, integrations, logging, and safe fallback handling.`,
    sections,
  };
}

export function serializeBuilderQaChecklistToMarkdown(checklist: BuilderQaChecklist) {
  const sections = checklist.sections.flatMap((section) => [
    `### ${section.title}`,
    ...section.items.map((item) => `- ${item}`),
    "",
  ]);

  return [
    "## QA Checklist",
    checklist.summary,
    "",
    ...sections,
  ].join("\n").trim();
}

