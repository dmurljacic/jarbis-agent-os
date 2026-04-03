import { generateBuilderDocumentationNotes, serializeBuilderDocumentationNotesToMarkdown } from "@/lib/builder-docs";
import { generateBuilderQaChecklist, serializeBuilderQaChecklistToMarkdown } from "@/lib/builder-qa";
import { validateBuilderPlanOutput } from "@/lib/server/validators";
import type { BuilderBuildPlan, BuilderPlanChange, BuilderPlanIssue } from "@/lib/types";

function ensureValidPlan(plan: BuilderBuildPlan) {
  const result = validateBuilderPlanOutput(plan);
  if (!result.ok) {
    throw new Error(result.error);
  }

  return result.value;
}

function renderChangeList(changes: BuilderPlanChange[], emptyMessage: string) {
  if (changes.length === 0) {
    return [emptyMessage];
  }

  return changes.flatMap((change) => {
    const details = change.details.map((detail) => `  - ${detail}`);
    const touchedAreas = change.touchedAreas.length > 0 ? [`  - Touched areas: ${change.touchedAreas.join(", ")}`] : [];
    return [
      `- ${change.title} [${change.priority}]`,
      `  - ${change.summary}`,
      ...details,
      ...touchedAreas,
    ];
  });
}

function renderIssues(issues: BuilderPlanIssue[]) {
  if (issues.length === 0) {
    return ["- None currently identified."];
  }

  return issues.map((issue) =>
    `- [${issue.type}] ${issue.title}: ${issue.description}${issue.mitigation ? ` Mitigation: ${issue.mitigation}` : ""}`,
  );
}

export function serializeBuilderPlanToJson(plan: BuilderBuildPlan, pretty = true) {
  const validated = ensureValidPlan(plan);
  return JSON.stringify(
    {
      ...validated,
      qaChecklist: validated.qaChecklist || generateBuilderQaChecklist(validated),
      documentationNotes: validated.documentationNotes || generateBuilderDocumentationNotes(validated),
    },
    null,
    pretty ? 2 : 0,
  );
}

export function serializeBuilderPlanToMarkdown(plan: BuilderBuildPlan) {
  const validated = ensureValidPlan(plan);
  const qaChecklist = validated.qaChecklist || generateBuilderQaChecklist(validated);
  const documentationNotes = validated.documentationNotes || generateBuilderDocumentationNotes(validated);

  return [
    `# ${validated.featureRequest.title || "Builder Plan"}`,
    "",
    "## Feature Request",
    `- Title: ${validated.featureRequest.title || "Untitled feature request"}`,
    `- Feature request: ${validated.featureRequest.featureRequest}`,
    `- Context: ${validated.featureRequest.context || "None provided."}`,
    `- Goals: ${validated.featureRequest.goals.length > 0 ? validated.featureRequest.goals.join("; ") : "None provided."}`,
    `- Constraints: ${validated.featureRequest.constraints.length > 0 ? validated.featureRequest.constraints.join("; ") : "None provided."}`,
    `- Requested by: ${validated.featureRequest.requestedBy || "Unknown"}`,
    "",
    "## Goal",
    validated.goal,
    "",
    "## Systems Impacted",
    ...validated.systemsImpacted.map((system) => `- ${system.label}: ${system.reason} Existing modules: ${system.existingModules.join(", ")}`),
    "",
    "## Reuse Opportunities",
    ...(validated.reuseOpportunities.length > 0
      ? validated.reuseOpportunities.map(
          (item) => `- ${item.title}: ${item.summary} Reuse: ${item.sourceFiles.join(", ")}. Why: ${item.rationale}`,
        )
      : ["- No specific reuse opportunities identified yet."]),
    "",
    "## Proposed Architecture",
    validated.proposedArchitecture.summary,
    ...validated.proposedArchitecture.components.flatMap((component) => [
      `- ${component.name}: ${component.responsibility}`,
      `  - Insertion points: ${component.insertionPoints.join(", ")}`,
    ]),
    ...(validated.proposedArchitecture.decisionNotes.length > 0
      ? ["", "Decision notes:", ...validated.proposedArchitecture.decisionNotes.map((note) => `- ${note}`)]
      : []),
    "",
    "## Data Model Changes",
    ...renderChangeList(validated.dataModelChanges, "- No data model changes required."),
    "",
    "## API / Service Changes",
    ...renderChangeList(validated.apiServiceChanges, "- No API or service changes required."),
    "",
    "## UI Changes",
    ...renderChangeList(validated.uiChanges, "- No UI changes required."),
    "",
    "## Automation / Jobs",
    ...renderChangeList(validated.automationJobs, "- No automation or job changes required."),
    "",
    "## Implementation Plan",
    ...validated.implementationPlan.map(
      (step) =>
        `${step.order}. ${step.title}: ${step.summary}${step.touchedAreas.length > 0 ? ` Touched areas: ${step.touchedAreas.join(", ")}.` : ""}${step.dependsOn.length > 0 ? ` Depends on: ${step.dependsOn.join(", ")}.` : ""}`,
    ),
    "",
    "## File-Level Task List",
    ...validated.fileLevelTaskList.map((task) => `- [${task.action}] ${task.path}: ${task.summary}`),
    "",
    "## Risks / Edge Cases",
    ...renderIssues(validated.risksEdgeCases),
    "",
    "## Test Plan",
    ...validated.testPlan.map((test) => `- [${test.layer}] ${test.area}: ${test.scenario}`),
    "",
    ...serializeBuilderQaChecklistToMarkdown(qaChecklist).split("\n"),
    "",
    ...serializeBuilderDocumentationNotesToMarkdown(documentationNotes).split("\n"),
    "",
    "## Acceptance Criteria",
    ...validated.acceptanceCriteria.map((criterion) => `- ${criterion}`),
    "",
    "## Codex Prompt",
    "```text",
    validated.codexPrompt,
    "```",
  ].join("\n");
}
