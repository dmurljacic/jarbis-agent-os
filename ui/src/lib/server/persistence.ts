import { access, mkdir, readFile, readdir } from "fs/promises";
import { resolve } from "path";
import { backupJsonRecordSnapshot, BackupServiceError, writeFileWithBackup } from "@/lib/server/backup";

export type PersistenceDocumentKey = "tasks" | "recipes" | "mealPlan" | "grocery" | "money" | "netWorth" | "settings" | "cfo" | "streaming" | "calendar" | "pushSubscriptions" | "agentMemory";
export type PersistenceDriver = "json" | "pocketbase";

type RuntimeEnvironment = {
  roots: {
    ui: string;
    project: string;
    data: string;
    temp: string;
  };
  storage: {
    driver: PersistenceDriver;
    pocketbaseUrl: string;
    collections: {
      documents: string;
      agentPrompts: string;
      buildRequests: string;
      buildPlans: string;
      agentRunSummaries: string;
      featureFlags: string;
      integrationRegistry: string;
    };
  };
  ollama: {
    baseUrl: string;
    generateUrl: string;
    model: string;
    timeoutMs: number;
  };
};

type PersistenceAdapter = {
  driver: PersistenceDriver;
  readDocument<T>(key: PersistenceDocumentKey, fallback: T): Promise<T>;
  writeDocument<T>(key: PersistenceDocumentKey, value: T): Promise<void>;
  listTempFiles(prefix?: string): Promise<string[]>;
};

type PocketBaseRecord<T> = {
  id: string;
  key: string;
  data: T;
  created?: string;
  updated?: string;
};

const DOCUMENT_FILES: Record<PersistenceDocumentKey, string> = {
  tasks: "tasks.json",
  recipes: "recipes.json",
  mealPlan: "meal_plan.json",
  grocery: "grocery_list.json",
  money: "money_events.json",
  netWorth: "net_worth.json",
  settings: "settings.json",
  cfo: "cfo.json",
  streaming: "streaming.json",
  calendar: "calendar.json",
  pushSubscriptions: "push_subscriptions.json",
  agentMemory: "agent_memory.json",
};

function trimTrailingSlash(value: string) {
  return value.replace(/\/+$/, "");
}

function normalizeOllamaBaseUrl(value: string) {
  const trimmed = trimTrailingSlash(value);
  return trimmed.endsWith("/api/generate") ? trimmed.slice(0, -"/api/generate".length) : trimmed;
}

function encodeFilterValue(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function defaultPocketBaseUrl() {
  return "http://127.0.0.1:8090";
}

function pocketBaseCollectionName(value: string | undefined, fallback: string) {
  const trimmed = value?.trim() || "";
  return trimmed || fallback;
}

function describeError(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

let runtimeEnvironment: RuntimeEnvironment | null = null;
let persistenceAdapter: PersistenceAdapter | null = null;

export function getRuntimeEnvironment(): RuntimeEnvironment {
  if (runtimeEnvironment) {
    return runtimeEnvironment;
  }

  const uiRoot = process.cwd();
  const projectRoot = resolve(uiRoot, "..");
  const isVercelRuntime = process.env.VERCEL === "1";
  const configuredPocketBaseUrl = trimTrailingSlash(process.env.POCKETBASE_URL?.trim() || "");
  const dataRoot = process.env.JARBIS_DATA_ROOT?.trim() || (isVercelRuntime ? "/tmp/jarbis-data" : resolve(projectRoot, "data"));
  const tempRoot = process.env.JARBIS_TEMP_ROOT?.trim() || (isVercelRuntime ? "/tmp/jarbis-temp" : resolve(uiRoot, "temp"));
  const ollamaBaseUrl = normalizeOllamaBaseUrl(process.env.OLLAMA_URL?.trim() || "http://127.0.0.1:11434");
  const shouldUsePocketBase = process.env.JARBIS_STORAGE_DRIVER === "pocketbase" && Boolean(configuredPocketBaseUrl);

  runtimeEnvironment = {
    roots: {
      ui: uiRoot,
      project: projectRoot,
      data: dataRoot,
      temp: tempRoot,
    },
    storage: {
      driver: shouldUsePocketBase ? "pocketbase" : "json",
      pocketbaseUrl: configuredPocketBaseUrl || defaultPocketBaseUrl(),
      collections: {
        documents: pocketBaseCollectionName(process.env.POCKETBASE_DOCUMENTS_COLLECTION, "jarbis_documents"),
        agentPrompts: pocketBaseCollectionName(process.env.POCKETBASE_AGENT_PROMPTS_COLLECTION, "agent_prompts"),
        buildRequests: pocketBaseCollectionName(process.env.POCKETBASE_BUILD_REQUESTS_COLLECTION, "build_requests"),
        buildPlans: pocketBaseCollectionName(process.env.POCKETBASE_BUILD_PLANS_COLLECTION, "build_plans"),
        agentRunSummaries: pocketBaseCollectionName(process.env.POCKETBASE_AGENT_RUN_SUMMARIES_COLLECTION, "agent_run_summaries"),
        featureFlags: pocketBaseCollectionName(process.env.POCKETBASE_FEATURE_FLAGS_COLLECTION, "feature_flags"),
        integrationRegistry: pocketBaseCollectionName(process.env.POCKETBASE_INTEGRATION_REGISTRY_COLLECTION, "integration_registry"),
      },
    },
    ollama: {
      baseUrl: ollamaBaseUrl,
      generateUrl: `${ollamaBaseUrl}/api/generate`,
      model: process.env.OLLAMA_MODEL?.trim() || process.env.JARBIS_MODEL?.trim() || "llama3.2",
      timeoutMs: 2500,
    },
  };

  return runtimeEnvironment;
}

class JsonFilePersistenceAdapter implements PersistenceAdapter {
  driver: PersistenceDriver = "json";

  constructor(private readonly runtime: RuntimeEnvironment) {}

  private documentPath(key: PersistenceDocumentKey) {
    return resolve(this.runtime.roots.data, DOCUMENT_FILES[key]);
  }

  private async ensureRoots() {
    await mkdir(this.runtime.roots.data, { recursive: true });
    await mkdir(this.runtime.roots.temp, { recursive: true });
  }

  private async exists(path: string) {
    try {
      await access(path);
      return true;
    } catch {
      return false;
    }
  }

  async readDocument<T>(key: PersistenceDocumentKey, fallback: T): Promise<T> {
    await this.ensureRoots();

    const path = this.documentPath(key);
    if (!(await this.exists(path))) {
      await this.writeDocument(key, fallback);
      return fallback;
    }

    try {
      const raw = await readFile(path, "utf8");
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  async writeDocument<T>(key: PersistenceDocumentKey, value: T) {
    await this.ensureRoots();
    await writeFileWithBackup(this.documentPath(key), JSON.stringify(value, null, 2), {
      actor: "persistence",
      reason: `write_document:${key}`,
      contentType: "json_document",
      metadata: {
        documentKey: key,
      },
    });
  }

  async listTempFiles(prefix = "") {
    await this.ensureRoots();

    try {
      const files = await readdir(this.runtime.roots.temp);
      return prefix ? files.filter((file) => file.startsWith(prefix)) : files;
    } catch {
      return [];
    }
  }
}

class PocketBasePersistenceAdapter implements PersistenceAdapter {
  driver: PersistenceDriver = "pocketbase";

  private readonly collectionName: string;
  private readonly fallbackAdapter: JsonFilePersistenceAdapter;

  constructor(private readonly runtime: RuntimeEnvironment) {
    this.collectionName = runtime.storage.collections.documents;
    this.fallbackAdapter = new JsonFilePersistenceAdapter(runtime);
  }

  private endpoint(path: string) {
    return `${this.runtime.storage.pocketbaseUrl}${path}`;
  }

  private warnFallback(action: "read" | "write", key: PersistenceDocumentKey, error: unknown) {
    console.warn(
      `[persistence] PocketBase ${action} failed for ${key}; falling back to local JSON. ${describeError(error, "Unknown error.")}`,
    );
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(this.endpoint(path), {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
      cache: "no-store",
    });

    if (!response.ok) {
      let detail = `${response.status} ${response.statusText}`;
      try {
        const payload = (await response.json()) as { message?: string; data?: unknown };
        detail = payload.message || JSON.stringify(payload.data) || detail;
      } catch {
        try {
          detail = await response.text();
        } catch {
          // Keep fallback detail.
        }
      }
      throw new Error(`PocketBase request failed for ${path}: ${detail}`);
    }

    return response.json() as Promise<T>;
  }

  private async findDocument<T>(key: PersistenceDocumentKey): Promise<PocketBaseRecord<T> | null> {
    const filter = encodeURIComponent(`key="${encodeFilterValue(key)}"`);
    const result = await this.request<{ items?: Array<PocketBaseRecord<T>> }>(
      `/api/collections/${this.collectionName}/records?filter=${filter}&perPage=1`,
    );
    return result.items?.[0] || null;
  }

  private async createDocument<T>(key: PersistenceDocumentKey, data: T) {
    await this.request<PocketBaseRecord<T>>(`/api/collections/${this.collectionName}/records`, {
      method: "POST",
      body: JSON.stringify({
        key,
        data,
      }),
    });
  }

  private async updateDocument<T>(id: string, key: PersistenceDocumentKey, data: T) {
    await this.request<PocketBaseRecord<T>>(`/api/collections/${this.collectionName}/records/${id}`, {
      method: "PATCH",
      body: JSON.stringify({
        key,
        data,
      }),
    });
  }

  async readDocument<T>(...args: [PersistenceDocumentKey, T]): Promise<T> {
    const [key, fallback] = args;

    try {
      const existing = await this.findDocument<T>(key);
      if (existing) {
        return existing.data;
      }

      const migrated = await this.fallbackAdapter.readDocument<T>(key, fallback);
      await this.createDocument(key, migrated);
      return migrated;
    } catch (error) {
      this.warnFallback("read", key, error);
      return this.fallbackAdapter.readDocument<T>(key, fallback);
    }
  }

  async writeDocument<T>(...args: [PersistenceDocumentKey, T]) {
    const [key, value] = args;

    try {
      const existing = await this.findDocument<T>(key);
      if (existing) {
        await backupJsonRecordSnapshot({
          recordScope: "json_documents",
          recordId: key,
          record: existing.data,
          originalPath: key,
          actor: "persistence",
          reason: `update_document:${key}`,
          contentType: "json_document",
          metadata: {
            documentKey: key,
            storageDriver: "pocketbase",
          },
        });
        await this.updateDocument(existing.id, key, value);
      } else {
        await this.createDocument(key, value);
      }
    } catch (error) {
      if (error instanceof BackupServiceError) {
        throw error;
      }
      this.warnFallback("write", key, error);
      await this.fallbackAdapter.writeDocument(key, value);
    }
  }

  async listTempFiles(prefix = "") {
    return this.fallbackAdapter.listTempFiles(prefix);
  }
}

export function getPersistenceAdapter(): PersistenceAdapter {
  if (persistenceAdapter) {
    return persistenceAdapter;
  }

  const runtime = getRuntimeEnvironment();
  persistenceAdapter = runtime.storage.driver === "pocketbase"
    ? new PocketBasePersistenceAdapter(runtime)
    : new JsonFilePersistenceAdapter(runtime);

  return persistenceAdapter;
}

export async function testPocketBaseConnection(url?: string) {
  const target = trimTrailingSlash(url?.trim() || getRuntimeEnvironment().storage.pocketbaseUrl);

  if (!target || target === defaultPocketBaseUrl()) {
    return {
      ok: false,
      message: "PocketBase URL is not configured. Set POCKETBASE_URL and JARBIS_STORAGE_DRIVER=pocketbase to enable durable storage.",
    };
  }

  try {
    const response = await fetch(`${target}/api/health`, {
      method: "GET",
      cache: "no-store",
    });

    if (!response.ok) {
      return {
        ok: false,
        message: `PocketBase health check failed with ${response.status} ${response.statusText}.`,
      };
    }

    return {
      ok: true,
      message: `PocketBase responded successfully at ${target}.`,
    };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Could not reach PocketBase.",
    };
  }
}
