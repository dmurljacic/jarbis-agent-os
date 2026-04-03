import type { BuilderBuildRequest, BuilderCreateRequestInput } from "@/lib/types";

export const BUILDER_SAMPLE_REQUEST_KEY = "ynab-target-categories-calendar";
export const BUILDER_SAMPLE_REQUEST_TITLE = "Add YNAB target categories to my calendar";

export const SAMPLE_BUILDER_BUILD_REQUEST: BuilderBuildRequest = {
  title: BUILDER_SAMPLE_REQUEST_TITLE,
  featureRequest: "Add YNAB target categories to my calendar so I can see budget target timing alongside the rest of my schedule.",
  context: "Jarbis already has YNAB sync logic and calendar integration paths, but target categories are not surfaced as a clear calendar planning view yet.",
  goals: [
    "Show relevant YNAB target categories in a calendar-friendly way.",
    "Reuse existing money-calendar and Google Calendar bridge logic where possible.",
    "Keep the design extensible for future finance planning features.",
  ],
  constraints: [
    "Do not create a parallel finance integration stack.",
    "Prefer the maintained Next.js service layer first.",
    "Keep new persistence additive and compatible with the shared adapter.",
  ],
  requestedBy: "fixture",
};

export const SAMPLE_BUILDER_CREATE_REQUEST_INPUT: BuilderCreateRequestInput = {
  title: SAMPLE_BUILDER_BUILD_REQUEST.title,
  description: SAMPLE_BUILDER_BUILD_REQUEST.featureRequest,
  status: "new",
  priority: "high",
  requestedBy: "demo-user",
  domain: "finance",
  notes: "Example Builder workflow request for proving the end-to-end planning, prompt generation, QA, and documentation flow.",
  context: SAMPLE_BUILDER_BUILD_REQUEST.context,
  goals: SAMPLE_BUILDER_BUILD_REQUEST.goals,
  constraints: SAMPLE_BUILDER_BUILD_REQUEST.constraints,
};

