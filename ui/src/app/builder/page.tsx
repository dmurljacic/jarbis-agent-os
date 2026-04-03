import { BuilderPageClient } from "@/components/builder/builder-page-client";
import { listBuildRequests } from "@/lib/server/builder-requests";
import { getStoredBuildPlan } from "@/lib/server/builder-store";
import { isFeatureEnabled } from "@/lib/server/feature-flags";

export default async function BuilderPage() {
  const requests = await listBuildRequests();
  const initialSelectedRequestId = requests[0]?.id || "";
  const initialPlan = initialSelectedRequestId ? await getStoredBuildPlan(initialSelectedRequestId) : null;
  const planGenerationEnabled = await isFeatureEnabled("builder_plan_generation", true);
  const obsidianExportEnabled = await isFeatureEnabled("builder_obsidian_export", true);
  const executionEnabled = await isFeatureEnabled("builder_execution_agent", true);

  return (
    <BuilderPageClient
      initialRequests={requests}
      initialSelectedRequestId={initialSelectedRequestId}
      initialPlan={initialPlan}
      planGenerationEnabled={planGenerationEnabled}
      obsidianExportEnabled={obsidianExportEnabled}
      executionEnabled={executionEnabled}
    />
  );
}

export const dynamic = "force-dynamic";
