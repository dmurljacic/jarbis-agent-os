/**
 * Builder storage boundary for requests, plans, and run summaries.
 *
 * This keeps the Builder workflow queryable through one server-side contract
 * while allowing the app to switch between PocketBase and local JSON without
 * changing route handlers or service code.
 */
import { access, mkdir, readFile } from "fs/promises";
import { resolve } from "path";
import { backupJsonRecordSnapshot, BackupServiceError, writeFileWithBackup } from "@/lib/server/backup";
import { getRuntimeEnvironment } from "@/lib/server/persistence";
import { validateBuilderAgentRunSummaryCollection, validateBuilderPlanOutput, validateBuilderRequestInput, validateBuilderStoredPlanCollection, validateBuilderStoredRequestCollection } from "@/lib/server/validators";
import type { BuilderAgentRunSummary, BuilderBuildRequest, BuilderStoredPlan, BuilderStoredRequest } from "@/lib/types";

type BuilderStorage = {
  listRequests(): Promise<BuilderStoredRequest[]>;
  getRequest(id: string): Promise<BuilderStoredRequest | null>;
  createRequest(input: Omit<BuilderStoredRequest, "id" | "createdAt" | "updatedAt">): Promise<BuilderStoredRequest>;
  updateRequest(id: string, input: Partial<Omit<BuilderStoredRequest, "id" | "createdAt">>): Promise<BuilderStoredRequest | null>;
  restoreRequest(record: BuilderStoredRequest): Promise<BuilderStoredRequest>;
  listPlans(): Promise<BuilderStoredPlan[]>;
  getPlanByRequestId(buildRequestId: string): Promise<BuilderStoredPlan | null>;
  savePlan(input: Omit<BuilderStoredPlan, "id" | "createdAt" | "updatedAt">): Promise<BuilderStoredPlan>;
  restorePlan(record: BuilderStoredPlan): Promise<BuilderStoredPlan>;
  listRunSummaries(): Promise<BuilderAgentRunSummary[]>;
  saveRunSummary(input: Omit<BuilderAgentRunSummary, "id" | "updatedAt"> & { id?: string; updatedAt?: string }): Promise<BuilderAgentRunSummary>;
  restoreRunSummary(record: BuilderAgentRunSummary): Promise<BuilderAgentRunSummary>;
};

type PocketBaseListResult<T> = {
  items?: T[];
};

type PocketBaseBuildRequestRecord = {
  id: string;
  title?: string;
  description?: string;
  status?: string;
  priority?: string;
  requested_by?: string;
  domain?: string;
  notes?: string;
  request_payload?: unknown;
  created?: string;
  updated?: string;
};

type PocketBaseBuildPlanRecord = {
  id: string;
  build_request_id?: string;
  request_title?: string;
  domain?: string;
  summary?: string;
  architecture?: unknown;
  phased_plan?: unknown;
  codex_prompt?: string;
  artifacts?: unknown;
  risks?: unknown;
  acceptance_criteria?: unknown;
  plan_payload?: unknown;
  latest_run_summary?: unknown;
  latest_run_summary_id?: string;
  latest_run_summary_expanded?: unknown;
  created?: string;
  updated?: string;
};

type PocketBaseBuilderRunSummaryRecord = {
  id: string;
  build_request_id?: string;
  build_plan_id?: string;
  request_title?: string;
  domain?: string;
  summary?: string;
  provider?: string;
  model?: string;
  artifact_kinds?: unknown;
  changed_areas?: unknown;
  outstanding_work?: unknown;
  generated_at?: string;
  created?: string;
  updated?: string;
};

const REQUESTS_FILE = "builder_requests.json";
const PLANS_FILE = "build_plans.json";
const RUN_SUMMARIES_FILE = "builder_run_summaries.json";

function nowIso() {
  return new Date().toISOString();
}

function createId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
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

function logJsonStorageWarning(message: string, metadata?: Record<string, unknown>) {
  const payload = metadata ? ` ${JSON.stringify(metadata)}` : "";
  console.warn(`[builder-store] ${message}${payload}`);
}

function inferTitleFromDescription(description: string) {
  const sentence = description.split(/[.!?\n]/)[0]?.trim() || "New build request";
  return sentence.length > 100 ? `${sentence.slice(0, 97).trim()}...` : sentence;
}

function normalizePlannerPayload(payload: BuilderBuildRequest): BuilderBuildRequest {
  return {
    title: payload.title.trim(),
    featureRequest: payload.featureRequest.trim(),
    context: payload.context.trim(),
    goals: payload.goals.map((item) => item.trim()).filter(Boolean),
    constraints: payload.constraints.map((item) => item.trim()).filter(Boolean),
    requestedBy: payload.requestedBy.trim(),
  };
}

function normalizeStoredRequest(
  input: Omit<BuilderStoredRequest, "id" | "createdAt" | "updatedAt"> & { id?: string; createdAt?: string; updatedAt?: string },
): BuilderStoredRequest {
  const createdAt = input.createdAt || nowIso();
  const updatedAt = input.updatedAt || createdAt;
  const title = input.title.trim() || inferTitleFromDescription(input.description);
  const requestedBy = input.requestedBy.trim() || input.requestPayload.requestedBy.trim() || "local-user";

  return {
    id: input.id || createId("build_request"),
    title,
    description: input.description.trim(),
    status: input.status,
    priority: input.priority,
    requestedBy,
    domain: input.domain.trim() || "general",
    notes: input.notes.trim(),
    requestPayload: normalizePlannerPayload({
      ...input.requestPayload,
      title,
      featureRequest: input.description.trim(),
      requestedBy,
    }),
    createdAt,
    updatedAt,
  };
}

function normalizeStoredPlan(
  input: Omit<BuilderStoredPlan, "id" | "createdAt" | "updatedAt"> & { id?: string; createdAt?: string; updatedAt?: string },
): BuilderStoredPlan {
  const createdAt = input.createdAt || nowIso();
  const updatedAt = input.updatedAt || createdAt;
  const validatedPlan = validateBuilderPlanOutput(input.planPayload);

  if (!validatedPlan.ok) {
    throw new Error(validatedPlan.error);
  }

  return {
    id: input.id || createId("build_plan"),
    buildRequestId: input.buildRequestId.trim(),
    requestTitle: input.requestTitle.trim() || validatedPlan.value.featureRequest.title,
    domain: input.domain.trim() || "general",
    summary: input.summary.trim(),
    architecture: validatedPlan.value.proposedArchitecture,
    phasedPlan: validatedPlan.value.implementationPlan,
    codexPrompt: input.codexPrompt.trim() || input.artifacts.codexPrompt.trim(),
    artifacts: {
      codexPrompt: input.artifacts.codexPrompt.trim() || input.codexPrompt.trim(),
      qaChecklist: input.artifacts.qaChecklist || validatedPlan.value.qaChecklist,
      documentationNotes: input.artifacts.documentationNotes || validatedPlan.value.documentationNotes,
      obsidianNote: input.artifacts.obsidianNote,
    },
    risks: validatedPlan.value.risksEdgeCases,
    acceptanceCriteria: validatedPlan.value.acceptanceCriteria,
    planPayload: validatedPlan.value,
    latestRunSummary: input.latestRunSummary,
    createdAt,
    updatedAt,
  };
}

function normalizeRunSummary(
  input: Omit<BuilderAgentRunSummary, "id" | "updatedAt"> & { id?: string; updatedAt?: string },
): BuilderAgentRunSummary {
  const generatedAt = input.generatedAt.trim() || nowIso();
  return {
    id: input.id || createId("builder_run"),
    buildRequestId: input.buildRequestId.trim(),
    buildPlanId: input.buildPlanId.trim(),
    requestTitle: input.requestTitle.trim(),
    domain: input.domain.trim() || "general",
    summary: input.summary.trim(),
    provider: input.provider.trim(),
    model: input.model.trim(),
    artifactKinds: Array.from(new Set(input.artifactKinds)),
    changedAreas: input.changedAreas.map((item) => item.trim()).filter(Boolean),
    outstandingWork: input.outstandingWork.map((item) => item.trim()).filter(Boolean),
    generatedAt,
    updatedAt: input.updatedAt?.trim() || generatedAt,
  };
}

function mapPocketBaseRequestRecord(record: PocketBaseBuildRequestRecord): BuilderStoredRequest | null {
  const requestPayloadResult = validateBuilderRequestInput(record.request_payload);
  if (!requestPayloadResult.ok || !record.id || !record.description || !record.created || !record.updated) {
    return null;
  }

  return normalizeStoredRequest({
    id: record.id,
    title: record.title || requestPayloadResult.value.title,
    description: record.description,
    status: record.status === "planning" || record.status === "planned" || record.status === "archived" ? record.status : "new",
    priority: record.priority === "low" || record.priority === "high" ? record.priority : "medium",
    requestedBy: record.requested_by || requestPayloadResult.value.requestedBy,
    domain: record.domain || "general",
    notes: record.notes || "",
    requestPayload: requestPayloadResult.value,
    createdAt: record.created,
    updatedAt: record.updated,
  });
}

function mapPocketBasePlanRecord(record: PocketBaseBuildPlanRecord): BuilderStoredPlan | null {
  const planPayloadResult = validateBuilderPlanOutput(record.plan_payload);
  if (!planPayloadResult.ok || !record.id || !record.build_request_id || !record.summary || !record.codex_prompt || !record.created || !record.updated) {
    return null;
  }

  const artifactsRecord = typeof record.artifacts === "object" && record.artifacts !== null
    ? record.artifacts as { codexPrompt?: unknown; qaChecklist?: unknown; documentationNotes?: unknown; obsidianNote?: unknown }
    : null;

  return normalizeStoredPlan({
    id: record.id,
    buildRequestId: record.build_request_id,
    requestTitle: record.request_title || planPayloadResult.value.featureRequest.title,
    domain: record.domain || "general",
    summary: record.summary,
    architecture: planPayloadResult.value.proposedArchitecture,
    phasedPlan: planPayloadResult.value.implementationPlan,
    codexPrompt: record.codex_prompt,
    artifacts: {
      codexPrompt: typeof artifactsRecord?.codexPrompt === "string" ? artifactsRecord.codexPrompt : record.codex_prompt,
      qaChecklist: planPayloadResult.value.qaChecklist,
      documentationNotes: planPayloadResult.value.documentationNotes,
      obsidianNote: typeof artifactsRecord?.obsidianNote === "object" && artifactsRecord.obsidianNote !== null
        ? artifactsRecord.obsidianNote as BuilderStoredPlan["artifacts"]["obsidianNote"]
        : undefined,
    },
    risks: planPayloadResult.value.risksEdgeCases,
    acceptanceCriteria: planPayloadResult.value.acceptanceCriteria,
    planPayload: planPayloadResult.value,
    createdAt: record.created,
    updatedAt: record.updated,
  });
}

function mapPocketBaseRunSummaryRecord(record: PocketBaseBuilderRunSummaryRecord): BuilderAgentRunSummary | null {
  if (!record.id || !record.build_request_id || !record.build_plan_id || !record.summary || !record.provider || !record.model || !record.generated_at || !record.updated) {
    return null;
  }

  return normalizeRunSummary({
    id: record.id,
    buildRequestId: record.build_request_id,
    buildPlanId: record.build_plan_id,
    requestTitle: record.request_title || "",
    domain: record.domain || "general",
    summary: record.summary,
    provider: record.provider,
    model: record.model,
    artifactKinds: Array.isArray(record.artifact_kinds) ? record.artifact_kinds.filter((item): item is "codex_prompt" | "qa_checklist" | "documentation_notes" =>
      item === "codex_prompt" || item === "qa_checklist" || item === "documentation_notes") : [],
    changedAreas: Array.isArray(record.changed_areas) ? record.changed_areas.filter((item): item is string => typeof item === "string") : [],
    outstandingWork: Array.isArray(record.outstanding_work) ? record.outstanding_work.filter((item): item is string => typeof item === "string") : [],
    generatedAt: record.generated_at,
    updatedAt: record.updated,
  });
}

class JsonBuilderStorage implements BuilderStorage {
  private readonly requestsPath: string;
  private readonly plansPath: string;
  private readonly runSummariesPath: string;

  constructor() {
    const runtime = getRuntimeEnvironment();
    this.requestsPath = resolve(runtime.roots.data, REQUESTS_FILE);
    this.plansPath = resolve(runtime.roots.data, PLANS_FILE);
    this.runSummariesPath = resolve(runtime.roots.data, RUN_SUMMARIES_FILE);
  }

  private async ensureRoots() {
    const runtime = getRuntimeEnvironment();
    await mkdir(runtime.roots.data, { recursive: true });
  }

  private async exists(path: string) {
    try {
      await access(path);
      return true;
    } catch {
      return false;
    }
  }

  private async readRequestsFile() {
    await this.ensureRoots();

    if (!(await this.exists(this.requestsPath))) {
      await writeFileWithBackup(this.requestsPath, JSON.stringify([], null, 2), {
        actor: "builder",
        reason: "initialize_builder_requests_file",
        contentType: "json_document",
      });
      return [] as BuilderStoredRequest[];
    }

    try {
      const raw = JSON.parse(await readFile(this.requestsPath, "utf8")) as unknown;
      const result = validateBuilderStoredRequestCollection(raw);
      if (result.ok) {
        return result.value;
      }

      logJsonStorageWarning("Ignoring invalid Builder request collection and returning an empty list.", {
        file: this.requestsPath,
        error: result.error,
      });
      return [];
    } catch (error) {
      logJsonStorageWarning("Could not parse Builder request storage file and returned an empty list.", {
        file: this.requestsPath,
        error: describeError(error, "Unknown error."),
      });
      return [];
    }
  }

  private async writeRequestsFile(items: BuilderStoredRequest[]) {
    await this.ensureRoots();
    await writeFileWithBackup(this.requestsPath, JSON.stringify(items, null, 2), {
      actor: "builder",
      reason: "write_builder_requests_file",
      contentType: "json_document",
      metadata: {
        file: "builder_requests",
      },
    });
  }

  private async readPlansFile() {
    await this.ensureRoots();

    if (!(await this.exists(this.plansPath))) {
      await writeFileWithBackup(this.plansPath, JSON.stringify([], null, 2), {
        actor: "builder",
        reason: "initialize_build_plans_file",
        contentType: "json_document",
      });
      return [] as BuilderStoredPlan[];
    }

    try {
      const raw = JSON.parse(await readFile(this.plansPath, "utf8")) as unknown;
      const result = validateBuilderStoredPlanCollection(raw);
      if (result.ok) {
        return result.value;
      }

      logJsonStorageWarning("Ignoring invalid Builder plan collection and returning an empty list.", {
        file: this.plansPath,
        error: result.error,
      });
      return [];
    } catch (error) {
      logJsonStorageWarning("Could not parse Builder plan storage file and returned an empty list.", {
        file: this.plansPath,
        error: describeError(error, "Unknown error."),
      });
      return [];
    }
  }

  private async writePlansFile(items: BuilderStoredPlan[]) {
    await this.ensureRoots();
    await writeFileWithBackup(this.plansPath, JSON.stringify(items, null, 2), {
      actor: "builder",
      reason: "write_build_plans_file",
      contentType: "json_document",
      metadata: {
        file: "build_plans",
      },
    });
  }

  private async readRunSummariesFile() {
    await this.ensureRoots();

    if (!(await this.exists(this.runSummariesPath))) {
      await writeFileWithBackup(this.runSummariesPath, JSON.stringify([], null, 2), {
        actor: "builder",
        reason: "initialize_builder_run_summaries_file",
        contentType: "json_document",
      });
      return [] as BuilderAgentRunSummary[];
    }

    try {
      const raw = JSON.parse(await readFile(this.runSummariesPath, "utf8")) as unknown;
      const result = validateBuilderAgentRunSummaryCollection(raw);
      if (result.ok) {
        return result.value;
      }

      logJsonStorageWarning("Ignoring invalid Builder run summary collection and returning an empty list.", {
        file: this.runSummariesPath,
        error: result.error,
      });
      return [];
    } catch (error) {
      logJsonStorageWarning("Could not parse Builder run summary storage file and returned an empty list.", {
        file: this.runSummariesPath,
        error: describeError(error, "Unknown error."),
      });
      return [];
    }
  }

  private async writeRunSummariesFile(items: BuilderAgentRunSummary[]) {
    await this.ensureRoots();
    await writeFileWithBackup(this.runSummariesPath, JSON.stringify(items, null, 2), {
      actor: "builder",
      reason: "write_builder_run_summaries_file",
      contentType: "json_document",
      metadata: {
        file: "builder_run_summaries",
      },
    });
  }

  async listRequests() {
    const items = await this.readRequestsFile();
    return [...items].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  async getRequest(id: string) {
    const items = await this.readRequestsFile();
    return items.find((item) => item.id === id) || null;
  }

  async listPlans() {
    const items = await this.readPlansFile();
    return [...items].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  }

  async createRequest(input: Omit<BuilderStoredRequest, "id" | "createdAt" | "updatedAt">) {
    const items = await this.readRequestsFile();
    const record = normalizeStoredRequest(input);
    items.unshift(record);
    await this.writeRequestsFile(items);
    return record;
  }

  async updateRequest(id: string, input: Partial<Omit<BuilderStoredRequest, "id" | "createdAt">>) {
    const items = await this.readRequestsFile();
    const index = items.findIndex((item) => item.id === id);

    if (index < 0) {
      return null;
    }

    const current = items[index];
    await backupJsonRecordSnapshot({
      recordScope: "builder_requests",
      recordId: current.id,
      record: current,
      originalPath: this.requestsPath,
      actor: "builder",
      reason: "update_build_request",
      contentType: "json_record",
    });
    const next = normalizeStoredRequest({
      ...current,
      ...input,
      id: current.id,
      createdAt: current.createdAt,
      updatedAt: nowIso(),
      requestPayload: input.requestPayload ? normalizePlannerPayload(input.requestPayload) : current.requestPayload,
    });

    items[index] = next;
    await this.writeRequestsFile(items);
    return next;
  }

  async restoreRequest(record: BuilderStoredRequest) {
    const items = await this.readRequestsFile();
    const existing = items.find((item) => item.id === record.id);

    if (existing) {
      await backupJsonRecordSnapshot({
        recordScope: "builder_requests",
        recordId: existing.id,
        record: existing,
        originalPath: this.requestsPath,
        actor: "restore",
        reason: "restore_build_request_before_restore",
        contentType: "json_record",
      });
    }

    const restored = normalizeStoredRequest(record);
    const nextItems = items.filter((item) => item.id !== restored.id);
    nextItems.unshift(restored);
    await this.writeRequestsFile(nextItems);
    return restored;
  }

  async getPlanByRequestId(buildRequestId: string) {
    const items = await this.readPlansFile();
    return items.find((item) => item.buildRequestId === buildRequestId) || null;
  }

  async savePlan(input: Omit<BuilderStoredPlan, "id" | "createdAt" | "updatedAt">) {
    const items = await this.readPlansFile();
    const existing = items.find((item) => item.buildRequestId === input.buildRequestId);
    if (existing) {
      await backupJsonRecordSnapshot({
        recordScope: "build_plans",
        recordId: existing.id,
        record: existing,
        originalPath: this.plansPath,
        actor: "builder",
        reason: "update_build_plan",
        contentType: "json_record",
      });
    }
    const record = normalizeStoredPlan({
      ...input,
      id: existing?.id,
      createdAt: existing?.createdAt,
      updatedAt: nowIso(),
    });
    const nextItems = items.filter((item) => item.buildRequestId !== input.buildRequestId);
    nextItems.unshift(record);
    await this.writePlansFile(nextItems);
    return record;
  }

  async restorePlan(record: BuilderStoredPlan) {
    const items = await this.readPlansFile();
    const existing = items.find((item) => item.id === record.id || item.buildRequestId === record.buildRequestId);

    if (existing) {
      await backupJsonRecordSnapshot({
        recordScope: "build_plans",
        recordId: existing.id,
        record: existing,
        originalPath: this.plansPath,
        actor: "restore",
        reason: "restore_build_plan_before_restore",
        contentType: "json_record",
      });
    }

    const restored = normalizeStoredPlan(record);
    const nextItems = items.filter((item) => item.id !== restored.id && item.buildRequestId !== restored.buildRequestId);
    nextItems.unshift(restored);
    await this.writePlansFile(nextItems);
    return restored;
  }

  async listRunSummaries() {
    const items = await this.readRunSummariesFile();
    return [...items].sort((left, right) => right.generatedAt.localeCompare(left.generatedAt));
  }

  async saveRunSummary(input: Omit<BuilderAgentRunSummary, "id" | "updatedAt"> & { id?: string; updatedAt?: string }) {
    const items = await this.readRunSummariesFile();
    const existing = input.id ? items.find((item) => item.id === input.id) : null;
    if (existing) {
      await backupJsonRecordSnapshot({
        recordScope: "agent_run_summaries",
        recordId: existing.id,
        record: existing,
        originalPath: this.runSummariesPath,
        actor: "builder",
        reason: "update_builder_run_summary",
        contentType: "json_record",
      });
    }
    const normalized = normalizeRunSummary(input);
    const nextItems = items.filter((item) => item.id !== normalized.id);
    nextItems.unshift(normalized);
    await this.writeRunSummariesFile(nextItems);
    return normalized;
  }

  async restoreRunSummary(record: BuilderAgentRunSummary) {
    const items = await this.readRunSummariesFile();
    const existing = items.find((item) => item.id === record.id);

    if (existing) {
      await backupJsonRecordSnapshot({
        recordScope: "agent_run_summaries",
        recordId: existing.id,
        record: existing,
        originalPath: this.runSummariesPath,
        actor: "restore",
        reason: "restore_builder_run_summary_before_restore",
        contentType: "json_record",
      });
    }

    const restored = normalizeRunSummary(record);
    const nextItems = items.filter((item) => item.id !== restored.id);
    nextItems.unshift(restored);
    await this.writeRunSummariesFile(nextItems);
    return restored;
  }
}

class PocketBaseBuilderStorage implements BuilderStorage {
  private readonly runtime = getRuntimeEnvironment();
  private readonly fallback = new JsonBuilderStorage();

  private endpoint(path: string) {
    return `${trimTrailingSlash(this.runtime.storage.pocketbaseUrl)}${path}`;
  }

  private warnFallback(action: string, error: unknown) {
    console.warn(`[builder-store] PocketBase ${action} failed; falling back to local JSON. ${describeError(error, "Unknown error.")}`);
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
        detail = await response.text();
      }
      throw new Error(detail);
    }

    return response.json() as Promise<T>;
  }

  private async findPlanRecord(buildRequestId: string) {
    const collection = this.runtime.storage.collections.buildPlans;
    const filter = encodeURIComponent(`build_request_id="${encodeFilterValue(buildRequestId)}"`);
    const result = await this.request<PocketBaseListResult<PocketBaseBuildPlanRecord>>(
      `/api/collections/${collection}/records?filter=${filter}&perPage=1`,
    );
    return result.items?.[0] || null;
  }

  private async listRunSummaryRecords(buildRequestId?: string) {
    const collection = this.runtime.storage.collections.agentRunSummaries;
    const filter = buildRequestId
      ? `&filter=${encodeURIComponent(`build_request_id="${encodeFilterValue(buildRequestId)}"`)}`
      : "";
    const result = await this.request<PocketBaseListResult<PocketBaseBuilderRunSummaryRecord>>(
      `/api/collections/${collection}/records?sort=-generated_at&perPage=200${filter}`,
    );
    return result.items || [];
  }

  private async findRunSummaryRecord(id: string) {
    const collection = this.runtime.storage.collections.agentRunSummaries;
    return this.request<PocketBaseBuilderRunSummaryRecord>(`/api/collections/${collection}/records/${id}`);
  }

  async listRequests() {
    try {
      const collection = this.runtime.storage.collections.buildRequests;
      const result = await this.request<PocketBaseListResult<PocketBaseBuildRequestRecord>>(
        `/api/collections/${collection}/records?sort=-updated&perPage=200`,
      );
      const items = (result.items || []).map((item) => mapPocketBaseRequestRecord(item)).filter((item): item is BuilderStoredRequest => Boolean(item));
      return items.length > 0 ? items : this.fallback.listRequests();
    } catch (error) {
      this.warnFallback("list", error);
      return this.fallback.listRequests();
    }
  }

  async getRequest(id: string) {
    try {
      const collection = this.runtime.storage.collections.buildRequests;
      const record = await this.request<PocketBaseBuildRequestRecord>(`/api/collections/${collection}/records/${id}`);
      return mapPocketBaseRequestRecord(record);
    } catch (error) {
      this.warnFallback("get request", error);
      return this.fallback.getRequest(id);
    }
  }

  async listPlans() {
    try {
      const collection = this.runtime.storage.collections.buildPlans;
      const result = await this.request<PocketBaseListResult<PocketBaseBuildPlanRecord>>(
        `/api/collections/${collection}/records?sort=-updated&perPage=200`,
      );
      const runSummaries = (await this.listRunSummaryRecords())
        .map((item) => mapPocketBaseRunSummaryRecord(item))
        .filter((item): item is BuilderAgentRunSummary => Boolean(item));
      const byPlanId = new Map(runSummaries.map((item) => [item.buildPlanId, item]));
      const items = (result.items || [])
        .map((item) => mapPocketBasePlanRecord(item))
        .filter((item): item is BuilderStoredPlan => Boolean(item))
        .map((item) => ({
          ...item,
          latestRunSummary: byPlanId.get(item.id) || item.latestRunSummary,
        }));
      return items.length > 0 ? items : this.fallback.listPlans();
    } catch (error) {
      this.warnFallback("list plans", error);
      return this.fallback.listPlans();
    }
  }

  async createRequest(input: Omit<BuilderStoredRequest, "id" | "createdAt" | "updatedAt">) {
    try {
      const collection = this.runtime.storage.collections.buildRequests;
      const normalized = normalizeStoredRequest(input);
      const record = await this.request<PocketBaseBuildRequestRecord>(`/api/collections/${collection}/records`, {
        method: "POST",
        body: JSON.stringify({
          title: normalized.title,
          description: normalized.description,
          status: normalized.status,
          priority: normalized.priority,
          requested_by: normalized.requestedBy,
          domain: normalized.domain,
          notes: normalized.notes,
          request_payload: normalized.requestPayload,
        }),
      });
      const mapped = mapPocketBaseRequestRecord(record);
      if (!mapped) {
        throw new Error("PocketBase returned an invalid build request record.");
      }
      return mapped;
    } catch (error) {
      this.warnFallback("create request", error);
      return this.fallback.createRequest(input);
    }
  }

  async updateRequest(id: string, input: Partial<Omit<BuilderStoredRequest, "id" | "createdAt">>) {
    try {
      const existing = await this.getRequest(id);
      if (!existing) {
        return null;
      }

      await backupJsonRecordSnapshot({
        recordScope: "builder_requests",
        recordId: existing.id,
        record: existing,
        originalPath: id,
        actor: "builder",
        reason: "update_build_request",
        contentType: "json_record",
        metadata: {
          storageDriver: "pocketbase",
        },
      });

      const next = normalizeStoredRequest({
        ...existing,
        ...input,
        id: existing.id,
        createdAt: existing.createdAt,
        updatedAt: nowIso(),
        requestPayload: input.requestPayload ? normalizePlannerPayload(input.requestPayload) : existing.requestPayload,
      });
      const collection = this.runtime.storage.collections.buildRequests;
      const record = await this.request<PocketBaseBuildRequestRecord>(`/api/collections/${collection}/records/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: next.title,
          description: next.description,
          status: next.status,
          priority: next.priority,
          requested_by: next.requestedBy,
          domain: next.domain,
          notes: next.notes,
          request_payload: next.requestPayload,
        }),
      });
      const mapped = mapPocketBaseRequestRecord(record);
      if (!mapped) {
        throw new Error("PocketBase returned an invalid updated build request record.");
      }
      return mapped;
    } catch (error) {
      if (error instanceof BackupServiceError) {
        throw error;
      }
      this.warnFallback("update request", error);
      return this.fallback.updateRequest(id, input);
    }
  }

  async restoreRequest(record: BuilderStoredRequest) {
    try {
      const existing = await this.getRequest(record.id);
      if (!existing) {
        throw new Error("Restoring a missing PocketBase build request is not supported yet.");
      }

      await backupJsonRecordSnapshot({
        recordScope: "builder_requests",
        recordId: existing.id,
        record: existing,
        originalPath: record.id,
        actor: "restore",
        reason: "restore_build_request_before_restore",
        contentType: "json_record",
        metadata: {
          storageDriver: "pocketbase",
        },
      });

      const next = normalizeStoredRequest(record);
      const collection = this.runtime.storage.collections.buildRequests;
      const updated = await this.request<PocketBaseBuildRequestRecord>(`/api/collections/${collection}/records/${record.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: next.title,
          description: next.description,
          status: next.status,
          priority: next.priority,
          requested_by: next.requestedBy,
          domain: next.domain,
          notes: next.notes,
          request_payload: next.requestPayload,
        }),
      });

      const mapped = mapPocketBaseRequestRecord(updated);
      if (!mapped) {
        throw new Error("PocketBase returned an invalid restored build request record.");
      }

      return mapped;
    } catch (error) {
      if (error instanceof BackupServiceError) {
        throw error;
      }
      this.warnFallback("restore request", error);
      return this.fallback.restoreRequest(record);
    }
  }

  async getPlanByRequestId(buildRequestId: string) {
    try {
      const record = await this.findPlanRecord(buildRequestId);
      if (!record) {
        return this.fallback.getPlanByRequestId(buildRequestId);
      }
      const plan = mapPocketBasePlanRecord(record);
      if (!plan) {
        return null;
      }
      const latestRun = (await this.listRunSummaryRecords(buildRequestId))
        .map((item) => mapPocketBaseRunSummaryRecord(item))
        .filter((item): item is BuilderAgentRunSummary => Boolean(item))[0];
      return {
        ...plan,
        latestRunSummary: latestRun || plan.latestRunSummary,
      };
    } catch (error) {
      this.warnFallback("get plan", error);
      return this.fallback.getPlanByRequestId(buildRequestId);
    }
  }

  async savePlan(input: Omit<BuilderStoredPlan, "id" | "createdAt" | "updatedAt">) {
    try {
      const normalized = normalizeStoredPlan(input);
      const collection = this.runtime.storage.collections.buildPlans;
      const existing = await this.findPlanRecord(normalized.buildRequestId);
      if (existing) {
        const existingMapped = mapPocketBasePlanRecord(existing);
        if (existingMapped) {
          await backupJsonRecordSnapshot({
            recordScope: "build_plans",
            recordId: existingMapped.id,
            record: existingMapped,
            originalPath: normalized.buildRequestId,
            actor: "builder",
            reason: "update_build_plan",
            contentType: "json_record",
            metadata: {
              storageDriver: "pocketbase",
            },
          });
        }
      }
      const method = existing ? "PATCH" : "POST";
      const path = existing
        ? `/api/collections/${collection}/records/${existing.id}`
        : `/api/collections/${collection}/records`;
      const record = await this.request<PocketBaseBuildPlanRecord>(path, {
        method,
        body: JSON.stringify({
          build_request_id: normalized.buildRequestId,
          request_title: normalized.requestTitle,
          domain: normalized.domain,
          summary: normalized.summary,
          architecture: normalized.architecture,
          phased_plan: normalized.phasedPlan,
          codex_prompt: normalized.codexPrompt,
          artifacts: normalized.artifacts,
          risks: normalized.risks,
          acceptance_criteria: normalized.acceptanceCriteria,
          plan_payload: normalized.planPayload,
        }),
      });
      const mapped = mapPocketBasePlanRecord(record);
      if (!mapped) {
        throw new Error("PocketBase returned an invalid build plan record.");
      }
      return mapped;
    } catch (error) {
      if (error instanceof BackupServiceError) {
        throw error;
      }
      this.warnFallback("save plan", error);
      return this.fallback.savePlan(input);
    }
  }

  async restorePlan(record: BuilderStoredPlan) {
    try {
      const existing = await this.findPlanRecord(record.buildRequestId);
      if (!existing) {
        throw new Error("Restoring a missing PocketBase build plan is not supported yet.");
      }

      const existingMapped = mapPocketBasePlanRecord(existing);
      if (existingMapped) {
        await backupJsonRecordSnapshot({
          recordScope: "build_plans",
          recordId: existingMapped.id,
          record: existingMapped,
          originalPath: record.buildRequestId,
          actor: "restore",
          reason: "restore_build_plan_before_restore",
          contentType: "json_record",
          metadata: {
            storageDriver: "pocketbase",
          },
        });
      }

      const normalized = normalizeStoredPlan(record);
      const collection = this.runtime.storage.collections.buildPlans;
      const updated = await this.request<PocketBaseBuildPlanRecord>(`/api/collections/${collection}/records/${existing.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          build_request_id: normalized.buildRequestId,
          request_title: normalized.requestTitle,
          domain: normalized.domain,
          summary: normalized.summary,
          architecture: normalized.architecture,
          phased_plan: normalized.phasedPlan,
          codex_prompt: normalized.codexPrompt,
          artifacts: normalized.artifacts,
          risks: normalized.risks,
          acceptance_criteria: normalized.acceptanceCriteria,
          plan_payload: normalized.planPayload,
        }),
      });

      const mapped = mapPocketBasePlanRecord(updated);
      if (!mapped) {
        throw new Error("PocketBase returned an invalid restored build plan record.");
      }

      return mapped;
    } catch (error) {
      if (error instanceof BackupServiceError) {
        throw error;
      }
      this.warnFallback("restore plan", error);
      return this.fallback.restorePlan(record);
    }
  }

  async listRunSummaries() {
    try {
      const items = (await this.listRunSummaryRecords())
        .map((item) => mapPocketBaseRunSummaryRecord(item))
        .filter((item): item is BuilderAgentRunSummary => Boolean(item));
      return items.length > 0 ? items : this.fallback.listRunSummaries();
    } catch (error) {
      this.warnFallback("list run summaries", error);
      return this.fallback.listRunSummaries();
    }
  }

  async saveRunSummary(input: Omit<BuilderAgentRunSummary, "id" | "updatedAt"> & { id?: string; updatedAt?: string }) {
    try {
      const normalized = normalizeRunSummary(input);
      if (input.id) {
        const existing = (await this.listRunSummaryRecords())
          .map((item) => mapPocketBaseRunSummaryRecord(item))
          .filter((item): item is BuilderAgentRunSummary => Boolean(item))
          .find((item) => item.id === input.id);
        if (existing) {
          await backupJsonRecordSnapshot({
            recordScope: "agent_run_summaries",
            recordId: existing.id,
            record: existing,
            originalPath: existing.buildPlanId,
            actor: "builder",
            reason: "update_builder_run_summary",
            contentType: "json_record",
            metadata: {
              storageDriver: "pocketbase",
            },
          });
        }
      }
      const collection = this.runtime.storage.collections.agentRunSummaries;
      const record = await this.request<PocketBaseBuilderRunSummaryRecord>(`/api/collections/${collection}/records`, {
        method: "POST",
        body: JSON.stringify({
          build_request_id: normalized.buildRequestId,
          build_plan_id: normalized.buildPlanId,
          request_title: normalized.requestTitle,
          domain: normalized.domain,
          summary: normalized.summary,
          provider: normalized.provider,
          model: normalized.model,
          artifact_kinds: normalized.artifactKinds,
          changed_areas: normalized.changedAreas,
          outstanding_work: normalized.outstandingWork,
          generated_at: normalized.generatedAt,
        }),
      });
      const mapped = mapPocketBaseRunSummaryRecord(record);
      if (!mapped) {
        throw new Error("PocketBase returned an invalid build run summary record.");
      }
      return mapped;
    } catch (error) {
      if (error instanceof BackupServiceError) {
        throw error;
      }
      this.warnFallback("save run summary", error);
      return this.fallback.saveRunSummary(input);
    }
  }

  async restoreRunSummary(record: BuilderAgentRunSummary) {
    try {
      const existing = await this.findRunSummaryRecord(record.id);
      const existingMapped = mapPocketBaseRunSummaryRecord(existing);
      if (!existingMapped) {
        throw new Error("Restoring a missing PocketBase builder run summary is not supported yet.");
      }

      await backupJsonRecordSnapshot({
        recordScope: "agent_run_summaries",
        recordId: existingMapped.id,
        record: existingMapped,
        originalPath: record.buildPlanId,
        actor: "restore",
        reason: "restore_builder_run_summary_before_restore",
        contentType: "json_record",
        metadata: {
          storageDriver: "pocketbase",
        },
      });

      const normalized = normalizeRunSummary(record);
      const collection = this.runtime.storage.collections.agentRunSummaries;
      const updated = await this.request<PocketBaseBuilderRunSummaryRecord>(`/api/collections/${collection}/records/${record.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          build_request_id: normalized.buildRequestId,
          build_plan_id: normalized.buildPlanId,
          request_title: normalized.requestTitle,
          domain: normalized.domain,
          summary: normalized.summary,
          provider: normalized.provider,
          model: normalized.model,
          artifact_kinds: normalized.artifactKinds,
          changed_areas: normalized.changedAreas,
          outstanding_work: normalized.outstandingWork,
          generated_at: normalized.generatedAt,
        }),
      });

      const mapped = mapPocketBaseRunSummaryRecord(updated);
      if (!mapped) {
        throw new Error("PocketBase returned an invalid restored builder run summary record.");
      }

      return mapped;
    } catch (error) {
      if (error instanceof BackupServiceError) {
        throw error;
      }
      this.warnFallback("restore run summary", error);
      return this.fallback.restoreRunSummary(record);
    }
  }
}

let builderStorage: BuilderStorage | null = null;

function getBuilderStorage(): BuilderStorage {
  if (builderStorage) {
    return builderStorage;
  }

  const runtime = getRuntimeEnvironment();
  builderStorage = runtime.storage.driver === "pocketbase"
    ? new PocketBaseBuilderStorage()
    : new JsonBuilderStorage();
  return builderStorage;
}

/**
 * Public Builder storage accessors used by routes and higher-level services.
 */
export async function listStoredBuildRequests() {
  return getBuilderStorage().listRequests();
}

export async function getStoredBuildRequest(id: string) {
  return getBuilderStorage().getRequest(id);
}

export async function createStoredBuildRequest(input: Omit<BuilderStoredRequest, "id" | "createdAt" | "updatedAt">) {
  return getBuilderStorage().createRequest(input);
}

export async function updateStoredBuildRequest(id: string, input: Partial<Omit<BuilderStoredRequest, "id" | "createdAt">>) {
  return getBuilderStorage().updateRequest(id, input);
}

export async function restoreStoredBuildRequest(record: BuilderStoredRequest) {
  return getBuilderStorage().restoreRequest(record);
}

export async function getStoredBuildPlan(buildRequestId: string) {
  return getBuilderStorage().getPlanByRequestId(buildRequestId);
}

export async function saveStoredBuildPlan(input: Omit<BuilderStoredPlan, "id" | "createdAt" | "updatedAt">) {
  return getBuilderStorage().savePlan(input);
}

export async function restoreStoredBuildPlan(record: BuilderStoredPlan) {
  return getBuilderStorage().restorePlan(record);
}

export async function listStoredBuildPlans() {
  return getBuilderStorage().listPlans();
}

export async function listStoredBuilderRunSummaries() {
  return getBuilderStorage().listRunSummaries();
}

export async function saveStoredBuilderRunSummary(input: Omit<BuilderAgentRunSummary, "id" | "updatedAt"> & { id?: string; updatedAt?: string }) {
  return getBuilderStorage().saveRunSummary(input);
}

export async function restoreStoredBuilderRunSummary(record: BuilderAgentRunSummary) {
  return getBuilderStorage().restoreRunSummary(record);
}
