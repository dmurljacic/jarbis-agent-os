import { access, mkdir, readFile } from "fs/promises";
import { resolve } from "path";
import { backupJsonRecordSnapshot, BackupServiceError, writeFileWithBackup } from "@/lib/server/backup";
import { getRuntimeEnvironment } from "@/lib/server/persistence";
import { validateFeatureFlagCollection } from "@/lib/server/validators";
import type { FeatureFlagRecord } from "@/lib/types";

type FeatureFlagStorage = {
  listFlags(): Promise<FeatureFlagRecord[]>;
  saveFlags(items: FeatureFlagRecord[]): Promise<FeatureFlagRecord[]>;
};

type PocketBaseFeatureFlagRecord = {
  id: string;
  key?: string;
  description?: string;
  enabled?: boolean;
  scope?: string;
  created?: string;
  updated?: string;
};

const FEATURE_FLAGS_FILE = "feature_flags.json";

function nowIso() {
  return new Date().toISOString();
}

function trimTrailingSlash(value: string) {
  return value.replace(/\/+$/, "");
}

function encodeFilterValue(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function describeError(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function normalizeFlag(input: Partial<FeatureFlagRecord> & Pick<FeatureFlagRecord, "key" | "enabled">): FeatureFlagRecord {
  return {
    key: input.key.trim(),
    description: input.description?.trim() || "",
    enabled: Boolean(input.enabled),
    scope: input.scope?.trim() || "global",
    updatedAt: input.updatedAt?.trim() || nowIso(),
  };
}

function mapPocketBaseFlagRecord(record: PocketBaseFeatureFlagRecord): FeatureFlagRecord | null {
  if (!record.key?.trim() || typeof record.enabled !== "boolean") {
    return null;
  }

  return normalizeFlag({
    key: record.key,
    description: record.description || "",
    enabled: record.enabled,
    scope: record.scope || "global",
    updatedAt: record.updated || record.created || "",
  });
}

class JsonFeatureFlagStorage implements FeatureFlagStorage {
  private readonly path = resolve(getRuntimeEnvironment().roots.data, FEATURE_FLAGS_FILE);

  private async ensureRoots() {
    await mkdir(getRuntimeEnvironment().roots.data, { recursive: true });
  }

  private async exists(path: string) {
    try {
      await access(path);
      return true;
    } catch {
      return false;
    }
  }

  async listFlags() {
    await this.ensureRoots();

    if (!(await this.exists(this.path))) {
      await writeFileWithBackup(this.path, JSON.stringify([], null, 2), {
        actor: "feature_flags",
        reason: "initialize_feature_flags_file",
        contentType: "json_document",
      });
      return [];
    }

    try {
      const raw = JSON.parse(await readFile(this.path, "utf8")) as unknown;
      const result = validateFeatureFlagCollection(raw);
      return result.ok ? [...result.value].sort((left, right) => left.key.localeCompare(right.key)) : [];
    } catch {
      return [];
    }
  }

  async saveFlags(items: FeatureFlagRecord[]) {
    await this.ensureRoots();
    const normalized = items.map((item) => normalizeFlag(item)).sort((left, right) => left.key.localeCompare(right.key));
    await writeFileWithBackup(this.path, JSON.stringify(normalized, null, 2), {
      actor: "feature_flags",
      reason: "save_feature_flags",
      contentType: "json_document",
    });
    return normalized;
  }
}

class PocketBaseFeatureFlagStorage implements FeatureFlagStorage {
  private readonly runtime = getRuntimeEnvironment();
  private readonly fallback = new JsonFeatureFlagStorage();

  private endpoint(path: string) {
    return `${trimTrailingSlash(this.runtime.storage.pocketbaseUrl)}${path}`;
  }

  private warnFallback(action: "list" | "save", error: unknown) {
    console.warn(
      `[feature-flags] PocketBase ${action} failed; falling back to local JSON. ${describeError(error, "Unknown error.")}`,
    );
  }

  private async request<T>(path: string, init?: RequestInit) {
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

  private async listRecordItems() {
    const collection = this.runtime.storage.collections.featureFlags;
    const response = await this.request<{ items?: PocketBaseFeatureFlagRecord[] }>(
      `/api/collections/${collection}/records?perPage=200&sort=key`,
    );
    return response.items || [];
  }

  private async findRecordByKey(key: string) {
    const collection = this.runtime.storage.collections.featureFlags;
    const filter = encodeURIComponent(`key="${encodeFilterValue(key)}"`);
    const response = await this.request<{ items?: PocketBaseFeatureFlagRecord[] }>(
      `/api/collections/${collection}/records?filter=${filter}&perPage=1`,
    );
    return response.items?.[0] || null;
  }

  private async createRecord(item: FeatureFlagRecord) {
    const collection = this.runtime.storage.collections.featureFlags;
    await this.request<PocketBaseFeatureFlagRecord>(`/api/collections/${collection}/records`, {
      method: "POST",
      body: JSON.stringify({
        key: item.key,
        description: item.description,
        enabled: item.enabled,
        scope: item.scope,
      }),
    });
  }

  private async updateRecord(id: string, item: FeatureFlagRecord) {
    const collection = this.runtime.storage.collections.featureFlags;
    await this.request<PocketBaseFeatureFlagRecord>(`/api/collections/${collection}/records/${id}`, {
      method: "PATCH",
      body: JSON.stringify({
        key: item.key,
        description: item.description,
        enabled: item.enabled,
        scope: item.scope,
      }),
    });
  }

  async listFlags() {
    try {
      const items = await this.listRecordItems();
      return items.map((item) => mapPocketBaseFlagRecord(item)).filter((item): item is FeatureFlagRecord => Boolean(item));
    } catch (error) {
      this.warnFallback("list", error);
      return this.fallback.listFlags();
    }
  }

  async saveFlags(items: FeatureFlagRecord[]) {
    const normalized = items.map((item) => normalizeFlag(item));

    try {
      for (const item of normalized) {
        const existing = await this.findRecordByKey(item.key);
        if (existing?.id) {
          const existingMapped = mapPocketBaseFlagRecord(existing);
          if (existingMapped) {
            await backupJsonRecordSnapshot({
              recordScope: "feature_flags",
              recordId: existingMapped.key,
              record: existingMapped,
              originalPath: item.key,
              actor: "feature_flags",
              reason: "update_feature_flag",
              contentType: "json_record",
              metadata: {
                storageDriver: "pocketbase",
              },
            });
          }
          await this.updateRecord(existing.id, item);
        } else {
          await this.createRecord(item);
        }
      }

      return this.listFlags();
    } catch (error) {
      if (error instanceof BackupServiceError) {
        throw error;
      }
      this.warnFallback("save", error);
      return this.fallback.saveFlags(normalized);
    }
  }
}

let featureFlagStorage: FeatureFlagStorage | null = null;

function getFeatureFlagStorage() {
  if (featureFlagStorage) {
    return featureFlagStorage;
  }

  featureFlagStorage =
    getRuntimeEnvironment().storage.driver === "pocketbase" ? new PocketBaseFeatureFlagStorage() : new JsonFeatureFlagStorage();

  return featureFlagStorage;
}

export async function listStoredFeatureFlags() {
  return getFeatureFlagStorage().listFlags();
}

export async function saveStoredFeatureFlags(items: FeatureFlagRecord[]) {
  return getFeatureFlagStorage().saveFlags(items);
}
