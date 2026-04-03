import { serializeBuilderDocumentationNotesToMarkdown } from "@/lib/builder-docs";
import { BUILDER_CODEX_PROMPT_TEMPLATES, generateCodexImplementationPrompt } from "@/lib/builder-codex-prompt";
import { serializeBuilderQaChecklistToMarkdown } from "@/lib/builder-qa";
import { SAMPLE_BUILDER_BUILD_REQUEST } from "@/lib/builder-sample";
import { renderBuilderPlanObsidianMarkdown } from "@/lib/server/builder-obsidian";
import { serializeBuilderPlanToJson, serializeBuilderPlanToMarkdown } from "@/lib/server/builder-format";
import { createDeterministicBuilderPlan } from "@/lib/server/builder";
import type { BuilderCodexPromptVariant } from "@/lib/types";

export const SAMPLE_BUILDER_BUILD_PLAN = createDeterministicBuilderPlan(SAMPLE_BUILDER_BUILD_REQUEST, [
  "Fixture generated from the deterministic builder planner.",
]);

export const SAMPLE_BUILDER_QA_CHECKLIST = SAMPLE_BUILDER_BUILD_PLAN.qaChecklist;
export const SAMPLE_BUILDER_QA_CHECKLIST_MARKDOWN = SAMPLE_BUILDER_QA_CHECKLIST
  ? serializeBuilderQaChecklistToMarkdown(SAMPLE_BUILDER_QA_CHECKLIST)
  : "";
export const SAMPLE_BUILDER_DOCUMENTATION_NOTES = SAMPLE_BUILDER_BUILD_PLAN.documentationNotes;
export const SAMPLE_BUILDER_DOCUMENTATION_NOTES_MARKDOWN = SAMPLE_BUILDER_DOCUMENTATION_NOTES
  ? serializeBuilderDocumentationNotesToMarkdown(SAMPLE_BUILDER_DOCUMENTATION_NOTES)
  : "";
export const SAMPLE_BUILDER_BUILD_PLAN_JSON = serializeBuilderPlanToJson(SAMPLE_BUILDER_BUILD_PLAN);
export const SAMPLE_BUILDER_BUILD_PLAN_MARKDOWN = serializeBuilderPlanToMarkdown(SAMPLE_BUILDER_BUILD_PLAN);
export const SAMPLE_BUILDER_STORED_REQUEST = {
  id: "build_request_sample_obsidian",
  title: SAMPLE_BUILDER_BUILD_REQUEST.title,
  description: SAMPLE_BUILDER_BUILD_REQUEST.featureRequest,
  status: "planned" as const,
  priority: "high" as const,
  requestedBy: SAMPLE_BUILDER_BUILD_REQUEST.requestedBy,
  domain: "finance",
  notes: "Fixture for local Obsidian markdown export.",
  requestPayload: SAMPLE_BUILDER_BUILD_REQUEST,
  createdAt: SAMPLE_BUILDER_BUILD_PLAN.metadata.generatedAt,
  updatedAt: SAMPLE_BUILDER_BUILD_PLAN.metadata.generatedAt,
};
export const SAMPLE_BUILDER_STORED_PLAN = {
  id: "build_plan_sample_obsidian",
  buildRequestId: SAMPLE_BUILDER_STORED_REQUEST.id,
  requestTitle: SAMPLE_BUILDER_STORED_REQUEST.title,
  domain: SAMPLE_BUILDER_STORED_REQUEST.domain,
  summary: SAMPLE_BUILDER_BUILD_PLAN.goal,
  architecture: SAMPLE_BUILDER_BUILD_PLAN.proposedArchitecture,
  phasedPlan: SAMPLE_BUILDER_BUILD_PLAN.implementationPlan,
  codexPrompt: SAMPLE_BUILDER_BUILD_PLAN.codexPrompt,
  artifacts: {
    codexPrompt: SAMPLE_BUILDER_BUILD_PLAN.codexPrompt,
    qaChecklist: SAMPLE_BUILDER_BUILD_PLAN.qaChecklist,
    documentationNotes: SAMPLE_BUILDER_BUILD_PLAN.documentationNotes,
  },
  risks: SAMPLE_BUILDER_BUILD_PLAN.risksEdgeCases,
  acceptanceCriteria: SAMPLE_BUILDER_BUILD_PLAN.acceptanceCriteria,
  planPayload: SAMPLE_BUILDER_BUILD_PLAN,
  createdAt: SAMPLE_BUILDER_BUILD_PLAN.metadata.generatedAt,
  updatedAt: SAMPLE_BUILDER_BUILD_PLAN.metadata.generatedAt,
};
export const SAMPLE_BUILDER_OBSIDIAN_MARKDOWN = renderBuilderPlanObsidianMarkdown(
  SAMPLE_BUILDER_STORED_REQUEST,
  SAMPLE_BUILDER_STORED_PLAN,
);
export const SAMPLE_CODEX_PROMPT_VARIANT: BuilderCodexPromptVariant = "implementation";
export const SAMPLE_CODEX_PROMPT_TEMPLATES = BUILDER_CODEX_PROMPT_TEMPLATES;
export const SAMPLE_GENERATED_CODEX_PROMPT = generateCodexImplementationPrompt(SAMPLE_BUILDER_BUILD_PLAN, {
  variant: SAMPLE_CODEX_PROMPT_VARIANT,
});
