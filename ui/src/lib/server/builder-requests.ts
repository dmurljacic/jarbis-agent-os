import { generateBuilderPlan } from "@/lib/server/builder";
import { createStoredBuildRequest, getStoredBuildPlan, getStoredBuildRequest, listStoredBuildRequests, saveStoredBuildPlan, saveStoredBuilderRunSummary, updateStoredBuildRequest } from "@/lib/server/builder-store";
import { assertFeatureEnabled, FeatureFlagServiceError } from "@/lib/server/feature-flags";
import type { BuilderBuildRequest, BuilderCreateRequestInput, BuilderStoredPlan, BuilderStoredRequest } from "@/lib/types";

type BuilderRequestActorContext = {
  actorId?: string;
  actorLabel?: string;
};

type BuilderRequestServiceOptions = {
  actor?: BuilderRequestActorContext;
};

export class BuilderRequestServiceError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

function nowIso() {
  return new Date().toISOString();
}

function logEvent(message: string, metadata?: Record<string, unknown>) {
  const payload = metadata ? ` ${JSON.stringify(metadata)}` : "";
  console.info(`[builder-requests] ${message}${payload}`);
}

function inferTitle(description: string) {
  const sentence = description.split(/[.!?\n]/)[0]?.trim() || "New build request";
  return sentence.length > 100 ? `${sentence.slice(0, 97).trim()}...` : sentence;
}

function toPlannerPayload(input: BuilderCreateRequestInput, options?: BuilderRequestServiceOptions): BuilderBuildRequest {
  const requestedBy = input.requestedBy.trim() || options?.actor?.actorLabel?.trim() || "local-user";
  const title = input.title.trim() || inferTitle(input.description);

  return {
    title,
    featureRequest: input.description.trim(),
    context: input.context.trim() || input.notes.trim(),
    goals: input.goals.map((item) => item.trim()).filter(Boolean),
    constraints: input.constraints.map((item) => item.trim()).filter(Boolean),
    requestedBy,
  };
}

function buildStoredPlanRecord(buildRequest: BuilderStoredRequest, planPayload: BuilderStoredPlan["planPayload"], latestRunSummary?: BuilderStoredPlan["latestRunSummary"]): Omit<BuilderStoredPlan, "id" | "createdAt" | "updatedAt"> {
  return {
    buildRequestId: buildRequest.id,
    requestTitle: buildRequest.title,
    domain: buildRequest.domain,
    summary: planPayload.goal,
    architecture: planPayload.proposedArchitecture,
    phasedPlan: planPayload.implementationPlan,
    codexPrompt: planPayload.codexPrompt,
    artifacts: {
      codexPrompt: planPayload.codexPrompt,
      qaChecklist: planPayload.qaChecklist,
      documentationNotes: planPayload.documentationNotes,
    },
    risks: planPayload.risksEdgeCases,
    acceptanceCriteria: planPayload.acceptanceCriteria,
    planPayload: {
      ...planPayload,
      metadata: {
        ...planPayload.metadata,
        generatedAt: planPayload.metadata.generatedAt || nowIso(),
      },
    },
    latestRunSummary,
  };
}

function buildRunSummaryRecord(buildRequest: BuilderStoredRequest, storedPlan: BuilderStoredPlan) {
  return {
    buildRequestId: buildRequest.id,
    buildPlanId: storedPlan.id,
    requestTitle: buildRequest.title,
    domain: buildRequest.domain,
    summary: storedPlan.summary,
    provider: storedPlan.planPayload.metadata.provider,
    model: storedPlan.planPayload.metadata.model,
    artifactKinds: [
      "codex_prompt",
      storedPlan.artifacts.qaChecklist ? "qa_checklist" : null,
      storedPlan.artifacts.documentationNotes ? "documentation_notes" : null,
    ].filter((item): item is "codex_prompt" | "qa_checklist" | "documentation_notes" => Boolean(item)),
    changedAreas: Array.from(new Set(storedPlan.phasedPlan.flatMap((step) => step.touchedAreas).filter(Boolean))),
    outstandingWork: storedPlan.phasedPlan.map((step) => step.title).slice(0, 6),
    generatedAt: storedPlan.planPayload.metadata.generatedAt || nowIso(),
  };
}

export async function createBuildRequest(input: BuilderCreateRequestInput, options?: BuilderRequestServiceOptions): Promise<BuilderStoredRequest> {
  const requestPayload = toPlannerPayload(input, options);

  logEvent("Creating build request.", {
    title: requestPayload.title,
    domain: input.domain || "general",
    actorId: options?.actor?.actorId || "",
  });

  return createStoredBuildRequest({
    title: requestPayload.title,
    description: input.description.trim(),
    status: input.status,
    priority: input.priority,
    requestedBy: requestPayload.requestedBy,
    domain: input.domain.trim() || "general",
    notes: input.notes.trim(),
    requestPayload,
  });
}

export async function listBuildRequests() {
  logEvent("Listing build requests.");
  return listStoredBuildRequests();
}

export async function getBuildRequest(id: string) {
  if (!id.trim()) {
    throw new BuilderRequestServiceError("Build request id is required.", 400);
  }

  return getStoredBuildRequest(id.trim());
}

export async function generateStoredPlanForRequest(id: string, options?: BuilderRequestServiceOptions): Promise<BuilderStoredPlan> {
  if (!id.trim()) {
    throw new BuilderRequestServiceError("Build request id is required.", 400);
  }

  const buildRequest = await getStoredBuildRequest(id.trim());
  if (!buildRequest) {
    throw new BuilderRequestServiceError("Build request not found.", 404);
  }

  try {
    await assertFeatureEnabled(
      "builder_plan_generation",
      "Builder plan generation is currently disabled by feature flag. You can still capture requests and review existing plans.",
    );
  } catch (error) {
    if (error instanceof FeatureFlagServiceError) {
      logEvent("Blocked build plan generation because the feature flag is disabled.", {
        buildRequestId: buildRequest.id,
        title: buildRequest.title,
      });
      throw new BuilderRequestServiceError(error.message, error.status);
    }
    throw error;
  }

  logEvent("Generating build plan.", {
    buildRequestId: buildRequest.id,
    title: buildRequest.title,
    actorId: options?.actor?.actorId || "",
  });

  await updateStoredBuildRequest(buildRequest.id, {
    status: "planning",
  });

  try {
    const planPayload = await generateBuilderPlan({
      ...buildRequest.requestPayload,
      requestedBy: buildRequest.requestedBy || buildRequest.requestPayload.requestedBy,
    });
    const storedPlan = await saveStoredBuildPlan(buildStoredPlanRecord(buildRequest, planPayload));
    const latestRunSummary = await saveStoredBuilderRunSummary(buildRunSummaryRecord(buildRequest, storedPlan));
    const finalStoredPlan = await saveStoredBuildPlan(buildStoredPlanRecord(buildRequest, planPayload, latestRunSummary));

    await updateStoredBuildRequest(buildRequest.id, {
      status: "planned",
    });

    logEvent("Stored build plan.", {
      buildRequestId: buildRequest.id,
      planId: finalStoredPlan.id,
      runSummaryId: latestRunSummary.id,
    });

    return finalStoredPlan;
  } catch (error) {
    await updateStoredBuildRequest(buildRequest.id, {
      status: buildRequest.status,
    });
    throw error instanceof BuilderRequestServiceError
      ? error
      : new BuilderRequestServiceError(error instanceof Error ? error.message : "Could not generate build plan.");
  }
}

export async function getStoredPlanForRequest(id: string) {
  if (!id.trim()) {
    throw new BuilderRequestServiceError("Build request id is required.", 400);
  }

  const buildRequest = await getStoredBuildRequest(id.trim());
  if (!buildRequest) {
    throw new BuilderRequestServiceError("Build request not found.", 404);
  }

  const plan = await getStoredBuildPlan(buildRequest.id);
  if (!plan) {
    throw new BuilderRequestServiceError("Build plan not found for this request.", 404);
  }

  logEvent("Fetched stored build plan.", {
    buildRequestId: buildRequest.id,
    planId: plan.id,
  });

  return plan;
}

// TODO(builder-auth): thread authenticated user context into BuilderRequestServiceOptions once app auth is introduced.
