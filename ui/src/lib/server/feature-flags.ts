import { listStoredFeatureFlags, saveStoredFeatureFlags } from "@/lib/server/feature-flag-store";
import type { FeatureFlagDefinition, FeatureFlagRecord, FeatureFlagUpdateInput, ResolvedFeatureFlag } from "@/lib/types";

export class FeatureFlagServiceError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

const FEATURE_FLAG_DEFINITIONS: FeatureFlagDefinition[] = [
  {
    key: "builder_plan_generation",
    description: "Allow the Builder workflow to generate and store new build plans from build requests.",
    scope: "builder",
    defaultEnabled: true,
  },
  {
    key: "builder_obsidian_export",
    description: "Allow Builder plans to be exported into a local Obsidian vault.",
    scope: "builder",
    defaultEnabled: true,
  },
  {
    key: "builder_execution_agent",
    description: "Allow Builder plans to be executed through the local execution-agent flow.",
    scope: "builder",
    defaultEnabled: true,
  },
  {
    key: "email_task_pipeline",
    description: "Allow inbound email processing through Hedwig, Alfred, Pam, Creed, and Batman.",
    scope: "agents",
    defaultEnabled: true,
  },
];

function nowIso() {
  return new Date().toISOString();
}

function logEvent(message: string, metadata?: Record<string, unknown>) {
  const payload = metadata ? ` ${JSON.stringify(metadata)}` : "";
  console.info(`[feature-flags] ${message}${payload}`);
}

function normalizeFlagKey(key: string) {
  return key.trim().toLowerCase();
}

export function getFeatureFlagEnvVarName(key: string) {
  return `JARBIS_FEATURE_FLAG_${normalizeFlagKey(key).replace(/[^a-z0-9]+/g, "_").toUpperCase()}`;
}

function parseBooleanEnvOverride(value: string | undefined) {
  const normalized = value?.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  if (["1", "true", "yes", "on", "enabled"].includes(normalized)) {
    return true;
  }

  if (["0", "false", "no", "off", "disabled"].includes(normalized)) {
    return false;
  }

  return null;
}

function getDefinitionMap() {
  return new Map(FEATURE_FLAG_DEFINITIONS.map((item) => [item.key, item]));
}

function mergeResolvedFlag(
  key: string,
  definition: FeatureFlagDefinition | undefined,
  stored: FeatureFlagRecord | undefined,
): ResolvedFeatureFlag {
  const envVarName = getFeatureFlagEnvVarName(key);
  const envOverride = parseBooleanEnvOverride(process.env[envVarName]);
  const defaultEnabled = definition?.defaultEnabled ?? false;
  const enabled = envOverride ?? stored?.enabled ?? defaultEnabled;

  return {
    key,
    description: definition?.description || stored?.description || "",
    enabled,
    scope: definition?.scope || stored?.scope || "custom",
    updatedAt: stored?.updatedAt || "",
    defaultEnabled,
    source: envOverride === null ? (stored ? "stored" : "default") : "env",
    envVarName,
  };
}

export async function listFeatureFlags(): Promise<ResolvedFeatureFlag[]> {
  const stored = await listStoredFeatureFlags();
  const definitionMap = getDefinitionMap();
  const storedMap = new Map(stored.map((item) => [normalizeFlagKey(item.key), item]));
  const keys = new Set<string>([
    ...FEATURE_FLAG_DEFINITIONS.map((item) => item.key),
    ...stored.map((item) => normalizeFlagKey(item.key)),
  ]);

  const flags = Array.from(keys)
    .map((key) => mergeResolvedFlag(key, definitionMap.get(key), storedMap.get(key)))
    .sort((left, right) => left.scope.localeCompare(right.scope) || left.key.localeCompare(right.key));

  return flags;
}

export async function getFeatureFlag(key: string) {
  const normalizedKey = normalizeFlagKey(key);
  const flags = await listFeatureFlags();
  return flags.find((item) => item.key === normalizedKey) || null;
}

export async function isFeatureEnabled(key: string, fallback = false) {
  const flag = await getFeatureFlag(key);
  return flag ? flag.enabled : fallback;
}

export async function assertFeatureEnabled(key: string, fallbackMessage?: string) {
  const flag = await getFeatureFlag(key);

  if (flag?.enabled) {
    return flag;
  }

  throw new FeatureFlagServiceError(
    fallbackMessage || `${flag?.description || "This feature"} is currently disabled by feature flag.`,
    403,
  );
}

export async function saveFeatureFlagUpdates(updates: FeatureFlagUpdateInput[]) {
  const existing = await listStoredFeatureFlags();
  const existingMap = new Map(existing.map((item) => [normalizeFlagKey(item.key), item]));
  const definitionMap = getDefinitionMap();
  const nextMap = new Map(existingMap);

  updates.forEach((update) => {
    const key = normalizeFlagKey(update.key);
    const definition = definitionMap.get(key);
    const current = existingMap.get(key);

    nextMap.set(key, {
      key,
      description: definition?.description || current?.description || "",
      enabled: update.enabled,
      scope: definition?.scope || current?.scope || "custom",
      updatedAt: nowIso(),
    });
  });

  await saveStoredFeatureFlags(Array.from(nextMap.values()));

  logEvent("Saved feature flag updates.", {
    keys: updates.map((item) => normalizeFlagKey(item.key)),
  });

  return listFeatureFlags();
}

export function listFeatureFlagDefinitions() {
  return FEATURE_FLAG_DEFINITIONS;
}
