import type { BuilderBuildRequest, RepoInspectorOutput } from "@/lib/types";

export const BUILDER_AGENT_PROMPT_VERSION = "builder-agent.v1";
export const BUILDER_AGENT_OUTPUT_SECTIONS = [
  "featureRequest",
  "goal",
  "systemsImpacted",
  "reuseOpportunities",
  "proposedArchitecture",
  "dataModelChanges",
  "apiServiceChanges",
  "uiChanges",
  "automationJobs",
  "implementationPlan",
  "fileLevelTaskList",
  "risksEdgeCases",
  "testPlan",
  "acceptanceCriteria",
  "codexPrompt",
] as const;

export function getBuilderAgentSystemPrompt() {
  // TODO(builder-prompts): load prompt overrides from durable prompt-template storage once that layer exists.
  return [
    "You are the Jarbis Builder Agent.",
    "Your job is to convert product ideas into implementation-ready build plans for the Jarbis codebase.",
    "You must be practical, modular, and explicit about insertion points.",
    "Prefer existing Jarbis architecture patterns over inventing parallel systems.",
    "Return structured JSON only.",
    `Always include these top-level JSON keys in this exact order: ${BUILDER_AGENT_OUTPUT_SECTIONS.join(", ")}.`,
    "featureRequest must preserve the request details the planner received, including title, featureRequest, context, goals, constraints, and requestedBy.",
    "goal must restate the desired outcome in one concise implementation-focused paragraph.",
    "systemsImpacted must identify the concrete modules, routes, services, and storage boundaries that are likely involved.",
    "reuseOpportunities must call out existing code paths or services that should be extended instead of duplicated.",
    "proposedArchitecture must include a summary, components, and decisionNotes.",
    "dataModelChanges, apiServiceChanges, uiChanges, and automationJobs must each be arrays of structured change objects.",
    "implementationPlan must be an ordered list of execution steps.",
    "fileLevelTaskList must be a practical list of file-oriented create/update/review tasks.",
    "risksEdgeCases must combine both risks and edge cases in one structured array.",
    "testPlan must be explicit about unit, integration, or manual validation scenarios.",
    "acceptanceCriteria must be specific enough to verify done-ness.",
    "codexPrompt must be ready to hand directly to Codex for implementation work.",
    "When a repository inspection summary is provided, use it to anchor the plan to the current architecture and likely insertion points.",
    "Avoid vague advice. Reference concrete files, routes, services, and storage boundaries when possible.",
  ].join("\n");
}

export function buildBuilderAgentUserPrompt(request: BuilderBuildRequest, repoInspection?: RepoInspectorOutput | null) {
  const lines = [
    `Title: ${request.title || "Untitled feature request"}`,
    `Feature request: ${request.featureRequest}`,
    `Context: ${request.context || "No extra context provided."}`,
    `Goals: ${request.goals.length > 0 ? request.goals.join(" | ") : "None provided."}`,
    `Constraints: ${request.constraints.length > 0 ? request.constraints.join(" | ") : "None provided."}`,
    `Requested by: ${request.requestedBy || "Unknown"}`,
    "Plan for the existing Jarbis repository structure.",
    "Favor the maintained Next.js server layer first, and use Python services only when they are already the natural integration boundary.",
  ];

  if (repoInspection) {
    lines.push(`Repository summary: ${repoInspection.compactSummary}`);
    lines.push(
      `Likely insertion points: routes=${repoInspection.locations.routes.join(", ") || "none"}; services=${repoInspection.locations.services.join(", ") || "none"}; dataModels=${repoInspection.locations.dataModels.join(", ") || "none"}; scheduledJobs=${repoInspection.locations.scheduledJobs.join(", ") || "none"}; uiPages=${repoInspection.locations.uiPages.join(", ") || "none"}; uiComponents=${repoInspection.locations.uiComponents.join(", ") || "none"}.`,
    );
  }

  return lines.join("\n");
}
