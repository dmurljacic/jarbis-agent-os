/**
 * Shared memory helpers for agent-owned records and reusable engine decisions.
 *
 * Creed owns this layer so agent workflows can persist structured summaries
 * without inventing a second storage pattern beside the existing agentMemory
 * document.
 */
import { randomUUID } from "crypto";
import { getPersistenceAdapter } from "@/lib/server/persistence";
import type {
  DecisionActionRecord,
  AgentEngineDecisionRecord,
  EmailMemoryStore,
  JarbisModuleKey,
  JarbisSharedEngine,
  JarbisAgentSystemName,
} from "@/lib/types";
import { getAgentDisplayName } from "@/lib/agent-registry";

const persistence = getPersistenceAdapter();

function nowIso() {
  return new Date().toISOString();
}

function logEvent(message: string, metadata?: Record<string, unknown>) {
  const payload = metadata ? ` ${JSON.stringify(metadata)}` : "";
  console.info(`[agent-memory] ${message}${payload}`);
}

export function defaultAgentMemoryStore(): EmailMemoryStore {
  return {
    records: [],
    engineDecisions: [],
    decisionActions: [],
    updatedAt: "",
  };
}

export async function readAgentMemoryStore() {
  const store = await persistence.readDocument<EmailMemoryStore>("agentMemory", defaultAgentMemoryStore());
  return {
    records: Array.isArray(store.records) ? store.records : [],
    engineDecisions: Array.isArray(store.engineDecisions) ? store.engineDecisions : [],
    decisionActions: Array.isArray(store.decisionActions) ? store.decisionActions : [],
    updatedAt: store.updatedAt || "",
  } satisfies EmailMemoryStore;
}

export async function writeAgentMemoryStore(store: EmailMemoryStore) {
  await persistence.writeDocument("agentMemory", {
    ...store,
    updatedAt: nowIso(),
  });
}

export async function recordAgentEngineDecision(input: {
  agentSystemName: JarbisAgentSystemName;
  engine: JarbisSharedEngine;
  moduleKey: JarbisModuleKey;
  action: string;
  summary: string;
  inputSummary: string;
  outputSummary: string;
  relatedRecordId?: string;
  relatedTaskId?: string;
  relatedRoute?: string;
}) {
  const store = await readAgentMemoryStore();
  const decision: AgentEngineDecisionRecord = {
    id: randomUUID(),
    agentSystemName: input.agentSystemName,
    agentDisplayName: getAgentDisplayName(input.agentSystemName),
    engine: input.engine,
    moduleKey: input.moduleKey,
    action: input.action,
    summary: input.summary,
    inputSummary: input.inputSummary,
    outputSummary: input.outputSummary,
    createdAt: nowIso(),
    relatedRecordId: input.relatedRecordId,
    relatedTaskId: input.relatedTaskId,
    relatedRoute: input.relatedRoute,
  };

  await writeAgentMemoryStore({
    ...store,
    engineDecisions: [decision, ...store.engineDecisions].slice(0, 300),
  });

  logEvent(`${decision.agentDisplayName} stored a reusable engine decision.`, {
    engine: decision.engine,
    moduleKey: decision.moduleKey,
    action: decision.action,
  });

  return decision;
}

export async function listRecentAgentEngineDecisions(options?: {
  moduleKey?: JarbisModuleKey;
  agentSystemName?: JarbisAgentSystemName;
  limit?: number;
}) {
  const store = await readAgentMemoryStore();
  const filtered = store.engineDecisions.filter((item) => {
    if (options?.moduleKey && item.moduleKey !== options.moduleKey) {
      return false;
    }
    if (options?.agentSystemName && item.agentSystemName !== options.agentSystemName) {
      return false;
    }
    return true;
  });

  return filtered.slice(0, options?.limit || 12);
}

export async function recordDecisionActionRecord(record: DecisionActionRecord) {
  const store = await readAgentMemoryStore();
  await writeAgentMemoryStore({
    ...store,
    decisionActions: [record, ...store.decisionActions].slice(0, 500),
  });

  logEvent(`${record.agentDisplayName} stored a decision action record.`, {
    source: record.source,
    mode: record.mode,
    state: record.state,
    tasks: record.tasks.length,
    reminders: record.reminderDrafts.length,
  });

  return record;
}

export async function listDecisionActionRecords(options?: {
  source?: DecisionActionRecord["source"];
  agentSystemName?: JarbisAgentSystemName;
  limit?: number;
}) {
  const store = await readAgentMemoryStore();
  const filtered = store.decisionActions.filter((item) => {
    if (options?.source && item.source !== options.source) {
      return false;
    }
    if (options?.agentSystemName && item.agentSystemName !== options.agentSystemName) {
      return false;
    }
    return true;
  });

  return filtered.slice(0, options?.limit || 20);
}
