/**
 * Builder-specific Obsidian export helpers.
 *
 * Start with Builder plans so Jarbis has a human-readable long-term memory
 * trail for build decisions. Future exports for QA checklists, docs notes, and
 * domain memory should extend this layer instead of creating separate writers.
 */
import { getStoredBuildPlan, getStoredBuildRequest, saveStoredBuildPlan } from "@/lib/server/builder-store";
import { serializeBuilderPlanToMarkdown } from "@/lib/server/builder-format";
import { assertFeatureEnabled, FeatureFlagServiceError } from "@/lib/server/feature-flags";
import { ObsidianServiceError, renderObsidianFrontmatter, writeObsidianMarkdownNote } from "@/lib/server/obsidian";
import type { BuilderStoredPlan, BuilderStoredRequest } from "@/lib/types";

export class BuilderObsidianExportError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

function logEvent(level: "info" | "warn" | "error", message: string, metadata?: Record<string, unknown>) {
  const payload = metadata ? ` ${JSON.stringify(metadata)}` : "";
  console[level](`[builder-obsidian] ${message}${payload}`);
}

function renderBuilderPlanFrontmatter(buildRequest: BuilderStoredRequest, storedPlan: BuilderStoredPlan) {
  return renderObsidianFrontmatter({
    type: "build_plan",
    domain: storedPlan.domain || buildRequest.domain || "general",
    status: buildRequest.status,
    created_at: storedPlan.createdAt,
    updated_at: storedPlan.updatedAt,
    source: "jarbis_builder",
    related_build_request_id: storedPlan.buildRequestId,
    build_plan_id: storedPlan.id,
    provider: storedPlan.planPayload.metadata.provider,
    model: storedPlan.planPayload.metadata.model,
  });
}

export function renderBuilderPlanObsidianMarkdown(buildRequest: BuilderStoredRequest, storedPlan: BuilderStoredPlan) {
  return `${renderBuilderPlanFrontmatter(buildRequest, storedPlan)}${serializeBuilderPlanToMarkdown(storedPlan.planPayload)}`.trimEnd();
}

export async function exportBuilderPlanToObsidian(buildRequest: BuilderStoredRequest, storedPlan: BuilderStoredPlan) {
  const markdown = renderBuilderPlanObsidianMarkdown(buildRequest, storedPlan);
  const title = storedPlan.requestTitle || buildRequest.title || storedPlan.planPayload.featureRequest.title || "Builder Plan";

  return writeObsidianMarkdownNote({
    folderKey: "builds",
    title,
    markdown,
  });
}

export async function exportStoredBuilderPlanToObsidian(buildRequestId: string) {
  const normalizedId = buildRequestId.trim();
  if (!normalizedId) {
    throw new BuilderObsidianExportError("Build request id is required.", 400);
  }

  try {
    await assertFeatureEnabled(
      "builder_obsidian_export",
      "Builder Obsidian export is currently disabled by feature flag.",
    );
  } catch (error) {
    if (error instanceof FeatureFlagServiceError) {
      logEvent("warn", "Blocked Builder Obsidian export because the feature flag is disabled.", {
        buildRequestId: normalizedId,
      });
      throw new BuilderObsidianExportError(error.message, error.status);
    }

    throw error;
  }

  const buildRequest = await getStoredBuildRequest(normalizedId);
  if (!buildRequest) {
    throw new BuilderObsidianExportError("Build request not found.", 404);
  }

  const storedPlan = await getStoredBuildPlan(normalizedId);
  if (!storedPlan) {
    throw new BuilderObsidianExportError("Build plan not found for this request.", 404);
  }

  logEvent("info", "Exporting Builder plan to Obsidian.", {
    buildRequestId: buildRequest.id,
    planId: storedPlan.id,
  });

  try {
    const result = await exportBuilderPlanToObsidian(buildRequest, storedPlan);

    if (result.status === "written") {
      await saveStoredBuildPlan({
        buildRequestId: storedPlan.buildRequestId,
        requestTitle: storedPlan.requestTitle,
        domain: storedPlan.domain,
        summary: storedPlan.summary,
        architecture: storedPlan.architecture,
        phasedPlan: storedPlan.phasedPlan,
        codexPrompt: storedPlan.codexPrompt,
        artifacts: {
          ...storedPlan.artifacts,
          obsidianNote: {
            folderKey: result.folderKey,
            relativePath: result.relativePath,
            filename: result.filename,
            exportedAt: new Date().toISOString(),
          },
        },
        risks: storedPlan.risks,
        acceptanceCriteria: storedPlan.acceptanceCriteria,
        planPayload: storedPlan.planPayload,
        latestRunSummary: storedPlan.latestRunSummary,
      });
    }

    return result;
  } catch (error) {
    if (error instanceof ObsidianServiceError) {
      throw new BuilderObsidianExportError(error.message, error.status);
    }

    logEvent("error", "Builder Obsidian export failed.", {
      buildRequestId: buildRequest.id,
      error: error instanceof Error ? error.message : "Unknown error.",
    });
    throw new BuilderObsidianExportError(
      error instanceof Error ? error.message : "Could not export the Builder plan to Obsidian.",
    );
  }
}

// TODO(builder-obsidian-export): add QA checklist and docs-note exports once those should become separate notes.
