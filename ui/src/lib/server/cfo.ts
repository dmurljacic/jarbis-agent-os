import { buildCFOProjection, buildCFOSnapshot, createDefaultCFOData, normalizeCFOData } from "@/lib/cfo";
import { getCFOSyncFoundation } from "@/lib/server/cfo-sync";
import { getPersistenceAdapter } from "@/lib/server/persistence";
import type { CFOData } from "@/lib/types";

const persistence = getPersistenceAdapter();

export async function getCFOData() {
  const data = await persistence.readDocument<CFOData>("cfo", createDefaultCFOData());
  return normalizeCFOData(data);
}

export async function saveCFOData(input: CFOData) {
  const normalized = normalizeCFOData({
    ...input,
    updatedAt: new Date().toISOString(),
  });
  await persistence.writeDocument("cfo", normalized);
  return normalized;
}

export async function getCFODashboard() {
  const data = await getCFOData();
  const snapshot = buildCFOSnapshot(data);
  const activeScenario = data.scenarios.find((scenario) => scenario.id === data.activeScenarioId) || data.scenarios[0];
  const projections = buildCFOProjection(data.accounts, activeScenario.assumptions, data.goals);
  const syncFoundation = await getCFOSyncFoundation(data);

  return {
    data,
    activeScenario,
    snapshot,
    projections,
    syncFoundation,
  };
}
