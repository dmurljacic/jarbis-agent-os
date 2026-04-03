import type {
  BuilderProviderConfig,
  BuilderProviderKey,
  ExecutionProviderConfig,
  ExecutionProviderKey,
  IntegrationConfig,
  ResolvedObsidianConfig,
  SettingsData,
} from "@/lib/types";
import { getRuntimeEnvironment } from "@/lib/server/persistence";
import { getSettings } from "@/lib/server/store";

function trimTrailingSlash(value: string) {
  return value.replace(/\/+$/, "");
}

function normalizeOllamaBaseUrl(value: string) {
  const trimmed = trimTrailingSlash(value);
  return trimmed.endsWith("/api/generate") ? trimmed.slice(0, -"/api/generate".length) : trimmed;
}

function parseBooleanLikeValue(value?: string | null) {
  const normalized = (value || "").trim().toLowerCase();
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

function normalizeBuilderProvider(value?: string | null): BuilderProviderKey | null {
  const normalized = (value || "").trim().toLowerCase();
  if (normalized === "deterministic" || normalized === "ollama" || normalized === "openai") {
    return normalized;
  }

  return null;
}

function normalizeExecutionProvider(value?: string | null): ExecutionProviderKey | null {
  const normalized = (value || "").trim().toLowerCase();
  if (normalized === "codex_cli" || normalized === "ollama" || normalized === "openai") {
    return normalized;
  }

  return null;
}

export function getIntegrationByKey(settings: SettingsData, key: string): IntegrationConfig | undefined {
  return settings.integrations.find((item) => item.key === key);
}

export function getIntegrationFieldValue(
  settings: SettingsData,
  integrationKey: string,
  fieldKey: string,
  fallback = "",
) {
  const integration = getIntegrationByKey(settings, integrationKey);
  return integration?.fields.find((field) => field.key === fieldKey)?.value || fallback;
}

export async function getResolvedSettings() {
  return getSettings();
}

export async function getResolvedOllamaConfig(settings?: SettingsData) {
  const resolvedSettings = settings || (await getResolvedSettings());
  const runtime = getRuntimeEnvironment();

  const configuredBaseUrl = normalizeOllamaBaseUrl(
    getIntegrationFieldValue(resolvedSettings, "ollama", "url", runtime.ollama.baseUrl),
  );

  return {
    baseUrl: configuredBaseUrl,
    generateUrl: `${configuredBaseUrl}/api/generate`,
    model: getIntegrationFieldValue(resolvedSettings, "ollama", "model", runtime.ollama.model),
    timeoutMs: runtime.ollama.timeoutMs,
  };
}

export async function getResolvedBuilderProviderConfig(settings?: SettingsData): Promise<BuilderProviderConfig> {
  const resolvedSettings = settings || (await getResolvedSettings());
  const envPreferred = normalizeBuilderProvider(process.env.JARBIS_BUILDER_PROVIDER);
  const envFallback = normalizeBuilderProvider(process.env.JARBIS_BUILDER_PROVIDER_FALLBACK) || "deterministic";
  const ollama = getIntegrationByKey(resolvedSettings, "ollama");
  const openai = getIntegrationByKey(resolvedSettings, "openai");

  const ollamaConfigured = Boolean(
    getIntegrationFieldValue(resolvedSettings, "ollama", "url")
    || getIntegrationFieldValue(resolvedSettings, "ollama", "model")
    || getRuntimeEnvironment().ollama.baseUrl,
  );
  const openaiConfigured = Boolean(
    getIntegrationFieldValue(resolvedSettings, "openai", "apiKey")
    || getIntegrationFieldValue(resolvedSettings, "openai", "baseUrl")
    || getIntegrationFieldValue(resolvedSettings, "openai", "model"),
  );

  if (envPreferred) {
    return {
      preferredProvider: envPreferred,
      fallbackProvider: envFallback,
      source: "env",
      ollamaConfigured,
      openaiConfigured,
    };
  }

  if (openaiConfigured && openai?.status === "connected") {
    return {
      preferredProvider: "openai",
      fallbackProvider: envFallback,
      source: "settings",
      ollamaConfigured,
      openaiConfigured,
    };
  }

  if (ollamaConfigured && (ollama?.status === "connected" || ollama?.status === "mock")) {
    return {
      preferredProvider: "ollama",
      fallbackProvider: envFallback,
      source: "settings",
      ollamaConfigured,
      openaiConfigured,
    };
  }

  return {
    preferredProvider: "deterministic",
    fallbackProvider: envFallback,
    source: "default",
    ollamaConfigured,
    openaiConfigured,
  };
}

export async function getResolvedExecutionProviderConfig(settings?: SettingsData): Promise<ExecutionProviderConfig> {
  const resolvedSettings = settings || (await getResolvedSettings());
  const envPreferred = normalizeExecutionProvider(process.env.JARBIS_EXECUTION_PROVIDER);
  const settingsPreferred = normalizeExecutionProvider(getIntegrationFieldValue(resolvedSettings, "codex", "provider"));
  const runtime = getRuntimeEnvironment();

  const ollamaConfigured = Boolean(
    getIntegrationFieldValue(resolvedSettings, "ollama", "url")
    || getIntegrationFieldValue(resolvedSettings, "ollama", "model")
    || runtime.ollama.baseUrl,
  );
  const openaiConfigured = Boolean(
    getIntegrationFieldValue(resolvedSettings, "openai", "apiKey")
    || getIntegrationFieldValue(resolvedSettings, "openai", "baseUrl")
    || getIntegrationFieldValue(resolvedSettings, "openai", "model"),
  );

  if (envPreferred) {
    return {
      preferredProvider: envPreferred,
      source: "env",
      model: (process.env.JARBIS_EXECUTION_MODEL || "").trim()
        || getIntegrationFieldValue(resolvedSettings, "codex", "model", "gpt-5-codex"),
      codexCliPath: (process.env.JARBIS_CODEX_CLI_PATH || "").trim()
        || getIntegrationFieldValue(resolvedSettings, "codex", "binaryPath", "codex"),
      ollamaConfigured,
      openaiConfigured,
    };
  }

  if (settingsPreferred) {
    return {
      preferredProvider: settingsPreferred,
      source: "settings",
      model: (process.env.JARBIS_EXECUTION_MODEL || "").trim()
        || getIntegrationFieldValue(resolvedSettings, "codex", "model", "gpt-5-codex"),
      codexCliPath: (process.env.JARBIS_CODEX_CLI_PATH || "").trim()
        || getIntegrationFieldValue(resolvedSettings, "codex", "binaryPath", "codex"),
      ollamaConfigured,
      openaiConfigured,
    };
  }

  return {
    preferredProvider: "codex_cli",
    source: "default",
    model: (process.env.JARBIS_EXECUTION_MODEL || "").trim()
      || getIntegrationFieldValue(resolvedSettings, "codex", "model", "gpt-5-codex"),
    codexCliPath: (process.env.JARBIS_CODEX_CLI_PATH || "").trim()
      || getIntegrationFieldValue(resolvedSettings, "codex", "binaryPath", "codex"),
    ollamaConfigured,
    openaiConfigured,
  };
}

export async function getResolvedObsidianConfig(settings?: SettingsData): Promise<ResolvedObsidianConfig> {
  const resolvedSettings = settings || (await getResolvedSettings());
  const settingsEnabled = parseBooleanLikeValue(getIntegrationFieldValue(resolvedSettings, "obsidian", "enabled"));
  const envEnabled = parseBooleanLikeValue(process.env.OBSIDIAN_ENABLED);
  const settingsVaultPath = getIntegrationFieldValue(resolvedSettings, "obsidian", "vaultPath");
  const settingsJarbisRoot = getIntegrationFieldValue(resolvedSettings, "obsidian", "jarbisRoot", "Jarbis");
  const envVaultPath = (process.env.OBSIDIAN_VAULT_PATH || "").trim();
  const envJarbisRoot = (process.env.OBSIDIAN_JARBIS_ROOT || "").trim();
  const source = envEnabled !== null || envVaultPath || envJarbisRoot
    ? "env"
    : settingsEnabled !== null || settingsVaultPath || settingsJarbisRoot !== "Jarbis"
      ? "settings"
      : "default";
  const enabled = envEnabled ?? settingsEnabled ?? false;
  const vaultPath = envVaultPath || settingsVaultPath;
  const jarbisRoot = envJarbisRoot || settingsJarbisRoot || "Jarbis";

  return {
    enabled,
    vaultPath,
    jarbisRoot,
    source,
    configured: Boolean(vaultPath),
  };
}

export function getPersistenceSummary(settings: SettingsData) {
  const runtime = getRuntimeEnvironment();
  const pocketbaseConfig = getIntegrationByKey(settings, "pocketbase");

  return {
    driver: settings.storage.mode === "pocketbase" ? "pocketbase" : runtime.storage.driver === "pocketbase" ? "pocketbase" : "local_json",
    dataRoot: settings.storage.dataRoot || runtime.roots.data,
    tempRoot: runtime.roots.temp,
    pocketbaseUrl:
      pocketbaseConfig?.fields.find((field) => field.key === "url")?.value ||
      runtime.storage.pocketbaseUrl,
    pocketbaseCollections: runtime.storage.collections,
  };
}
