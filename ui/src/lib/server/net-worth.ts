/**
 * Money-module net worth service.
 *
 * This keeps manual account entry and snapshot history in a dedicated store so
 * Oscar can plan from it later without coupling the feature to import logic.
 */
import { getAgentDisplayName } from "@/lib/agent-registry";
import { getPersistenceAdapter } from "@/lib/server/persistence";
import type {
  NetWorthAccount,
  NetWorthAccountCategory,
  NetWorthDashboard,
  NetWorthData,
  NetWorthSnapshot,
  NetWorthSummary,
} from "@/lib/types";

const persistence = getPersistenceAdapter();

function nowIso() {
  return new Date().toISOString();
}

function createId(prefix: string) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function logEvent(message: string, metadata?: Record<string, unknown>) {
  const payload = metadata ? ` ${JSON.stringify(metadata)}` : "";
  console.info(`[net-worth] ${message}${payload}`);
}

function defaultSummary(): NetWorthSummary {
  return {
    totalAssets: 0,
    totalLiabilities: 0,
    netWorth: 0,
    assetCount: 0,
    liabilityCount: 0,
  };
}

function defaultData(): NetWorthData {
  return {
    accounts: [],
    snapshots: [],
    updatedAt: "",
  };
}

const defaultCategoryForKind: Record<NetWorthAccount["kind"], NetWorthAccountCategory> = {
  asset: "cash",
  liability: "credit_card",
};

function normalizeAccount(input: Partial<NetWorthAccount>, index = 0): NetWorthAccount {
  const kind = input.kind === "liability" ? "liability" : "asset";
  return {
    id: input.id || createId(`net_worth_${index}`),
    name: (input.name || "").trim() || `${kind === "asset" ? "Asset" : "Liability"} ${index + 1}`,
    category: input.category || defaultCategoryForKind[kind],
    kind,
    balance: Number.isFinite(Number(input.balance)) ? Number(input.balance) : 0,
    source: "manual",
    note: (input.note || "").trim(),
    lastUpdatedAt: input.lastUpdatedAt || nowIso(),
  };
}

export function summarizeNetWorth(accounts: NetWorthAccount[]): NetWorthSummary {
  const totalAssets = accounts
    .filter((account) => account.kind === "asset")
    .reduce((sum, account) => sum + Math.max(0, account.balance), 0);
  const totalLiabilities = accounts
    .filter((account) => account.kind === "liability")
    .reduce((sum, account) => sum + Math.max(0, account.balance), 0);

  return {
    totalAssets,
    totalLiabilities,
    netWorth: totalAssets - totalLiabilities,
    assetCount: accounts.filter((account) => account.kind === "asset").length,
    liabilityCount: accounts.filter((account) => account.kind === "liability").length,
  };
}

async function readNetWorthData() {
  const data = await persistence.readDocument<NetWorthData>("netWorth", defaultData());
  return {
    accounts: Array.isArray(data.accounts) ? data.accounts.map((account, index) => normalizeAccount(account, index)) : [],
    snapshots: Array.isArray(data.snapshots)
      ? data.snapshots.map((snapshot) => ({
          id: snapshot.id || createId("net_worth_snapshot"),
          createdAt: snapshot.createdAt || "",
          summary: snapshot.summary || defaultSummary(),
          accounts: Array.isArray(snapshot.accounts) ? snapshot.accounts.map((account, index) => normalizeAccount(account, index)) : [],
        }))
      : [],
    updatedAt: data.updatedAt || "",
  } satisfies NetWorthData;
}

async function writeNetWorthData(data: NetWorthData) {
  await persistence.writeDocument("netWorth", {
    ...data,
    updatedAt: nowIso(),
  });
}

export async function getNetWorthDashboard(): Promise<NetWorthDashboard> {
  const data = await readNetWorthData();
  return {
    accounts: data.accounts,
    snapshots: data.snapshots,
    summary: summarizeNetWorth(data.accounts),
    lastUpdatedAt: data.updatedAt,
  };
}

export async function saveNetWorthAccounts(accounts: NetWorthAccount[]): Promise<NetWorthDashboard> {
  const normalizedAccounts = accounts.map((account, index) => normalizeAccount({ ...account, lastUpdatedAt: nowIso() }, index));
  const summary = summarizeNetWorth(normalizedAccounts);
  const snapshot: NetWorthSnapshot = {
    id: createId("net_worth_snapshot"),
    createdAt: nowIso(),
    summary,
    accounts: normalizedAccounts,
  };
  const current = await readNetWorthData();
  const next: NetWorthData = {
    accounts: normalizedAccounts,
    snapshots: [snapshot, ...current.snapshots].slice(0, 120),
    updatedAt: nowIso(),
  };

  await writeNetWorthData(next);

  logEvent(`${getAgentDisplayName("finance_agent")} updated manual net worth and ${getAgentDisplayName("memory_agent")} stored a snapshot.`, {
    accountCount: normalizedAccounts.length,
    netWorth: summary.netWorth,
  });

  return {
    accounts: next.accounts,
    snapshots: next.snapshots,
    summary,
    lastUpdatedAt: next.updatedAt,
  };
}
