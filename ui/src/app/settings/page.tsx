import { SettingsPageClient } from "@/components/settings/settings-page-client";
import { getPersistenceSummary } from "@/lib/server/config";
import { listFeatureFlags } from "@/lib/server/feature-flags";
import { getSettings } from "@/lib/server/store";

export default async function SettingsPage() {
  const settings = await getSettings();
  const featureFlags = await listFeatureFlags();

  return (
    <SettingsPageClient
      initialSettings={settings}
      initialFeatureFlags={featureFlags}
      persistenceSummary={getPersistenceSummary(settings)}
    />
  );
}
export const dynamic = "force-dynamic";
