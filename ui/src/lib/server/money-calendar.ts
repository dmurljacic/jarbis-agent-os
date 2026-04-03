import { spawn } from "child_process";
import { readFile } from "fs/promises";
import { delimiter, join, resolve } from "path";
import type {
  CalendarSyncJob,
  MoneyCalendarDashboard,
  MoneyCalendarSettings,
  MoneyCalendarSyncState,
  MoneyCalendarOwnershipState,
  YnabCalendarEvent,
  YnabCalendarMapping,
  YnabTransactionSyncRecord,
} from "@/lib/types";
import { getIntegrationFieldValue } from "@/lib/server/config";
import { runGoogleCalendarBridge } from "@/lib/server/google-calendar-bridge";
import { getRuntimeEnvironment } from "@/lib/server/persistence";
import { getSettings } from "@/lib/server/store";

type MoneyCalendarSyncStoreFile = {
  version?: number;
  records?: Array<Record<string, unknown>>;
  jobs?: Array<Record<string, unknown>>;
};

const METADATA_PREFIX = "jarbis_";

function parseAmount(raw: string) {
  const normalized = raw.replace(/\$/g, "").replace(/,/g, "").trim();
  const amount = Number(normalized);
  return Number.isFinite(amount) ? amount : 0;
}

function parseKeyValueLines(text: string) {
  const values: Record<string, string> = {};
  if (!text.trim()) {
    return values;
  }

  text.split("\n").forEach((line) => {
    const index = line.indexOf(":");
    if (index === -1) {
      return;
    }

    const key = line.slice(0, index).trim().toLowerCase();
    const value = line.slice(index + 1).trim();
    values[key] = value;
  });

  return values;
}

function parseMetadata(text: string) {
  const raw = parseKeyValueLines(text);
  return Object.fromEntries(Object.entries(raw).filter(([key]) => key.startsWith(METADATA_PREFIX)));
}

function normalizeRecord(record: Record<string, unknown>): YnabTransactionSyncRecord {
  return {
    id: String(record.id || ""),
    plannedSpendingEventId: String(record.planned_spending_event_id || ""),
    ynabScheduledTransactionId: String(record.ynab_scheduled_transaction_id || ""),
    ynabTransactionId: String(record.ynab_transaction_id || ""),
    ynabCalendarEventId: String(record.ynab_calendar_event_id || ""),
    syncKey: String(record.sync_key || ""),
    syncState: (record.sync_state as MoneyCalendarSyncState) || "pending",
    ownershipState: (record.ownership_state as MoneyCalendarOwnershipState) || "planned_intent",
    lastSyncedAt: String(record.last_synced_at || ""),
    plannedFingerprint: String(record.planned_fingerprint || ""),
    ynabPlaceholderFingerprint: String(record.ynab_placeholder_fingerprint || ""),
    ynabFinalFingerprint: String(record.ynab_final_fingerprint || ""),
    ynabCalendarFingerprint: String(record.ynab_calendar_fingerprint || ""),
    plannedEventDeleted: Boolean(record.planned_event_deleted),
  };
}

function normalizeJob(job: Record<string, unknown>): CalendarSyncJob {
  return {
    id: String(job.id || ""),
    jobType: (job.job_type as CalendarSyncJob["jobType"]) || "ynab_output_sync",
    provider: (job.provider as CalendarSyncJob["provider"]) || "ynab",
    startedAt: String(job.started_at || ""),
    completedAt: String(job.completed_at || ""),
    status: (job.status as CalendarSyncJob["status"]) || "success",
    itemCount: Number(job.item_count || 0),
    warnings: Array.isArray(job.warnings) ? job.warnings.filter((value): value is string => typeof value === "string") : [],
    errors: Array.isArray(job.errors) ? job.errors.filter((value): value is string => typeof value === "string") : [],
    notes: String(job.notes || ""),
  };
}

async function readSyncStore(): Promise<MoneyCalendarSyncStoreFile> {
  const runtime = getRuntimeEnvironment();
  const path = resolve(runtime.roots.data, "money_calendar_sync.json");

  try {
    const raw = await readFile(path, "utf8");
    return JSON.parse(raw) as MoneyCalendarSyncStoreFile;
  } catch {
    return { version: 2, records: [], jobs: [] };
  }
}

function buildSettings(): MoneyCalendarSettings {
  const titleFormat = (process.env.YNAB_CALENDAR_TITLE_FORMAT?.trim() || "category_payee_amount") as MoneyCalendarSettings["titleFormat"];
  const sinceDate = process.env.JARBIS_YNAB_OUTPUT_SINCE_DATE?.trim() || "";
  return {
    ynabTransactionsCalendarName: process.env.YNAB_TRANSACTIONS_CALENDAR_NAME?.trim() || process.env.YNAB_CALENDAR_NAME?.trim() || "YNAB Transactions",
    ynabScheduledCalendarName: process.env.YNAB_SCHEDULED_CALENDAR_NAME?.trim() || "YNAB Scheduled",
    plannedSpendingCalendarName: process.env.PLANNED_SPENDING_CALENDAR_NAME?.trim() || "Planned Spending",
    titleFormat,
    writeBackEnabled: false,
    historicalMode: sinceDate ? "since_date" : "all",
    historicalSinceDate: sinceDate,
  };
}

async function resolveCalendarMapping(
  settings: Awaited<ReturnType<typeof getSettings>>,
  fieldName: string,
  fallbackCalendarId: string,
  calendarName: string,
): Promise<YnabCalendarMapping | null> {
  const configuredCalendarId = getIntegrationFieldValue(settings, "google-calendar", fieldName, fallbackCalendarId);

  if (configuredCalendarId) {
    return {
      calendarId: configuredCalendarId,
      calendarName,
      titleFormat: buildSettings().titleFormat,
      sourceOfTruth: "ynab",
      writeBackEnabled: false,
      lastSyncedAt: "",
    };
  }

  const result = await runGoogleCalendarBridge("list-calendars", {});
  if (!result.ok || !Array.isArray(result.calendars)) {
    return null;
  }

  const match = result.calendars.find((item) => String(item.summary || "").trim().toLowerCase() === calendarName.toLowerCase());
  if (!match) {
    return null;
  }

  return {
    calendarId: String(match.id || ""),
    calendarName: String(match.summary || calendarName),
    titleFormat: buildSettings().titleFormat,
    sourceOfTruth: "ynab",
    writeBackEnabled: false,
    lastSyncedAt: "",
  };
}

async function resolveMoneyCalendarMappings(): Promise<YnabCalendarMapping[]> {
  const settings = await getSettings();
  const [transactions, scheduled] = await Promise.all([
    resolveCalendarMapping(
      settings,
      "moneyCalendarId",
      process.env.GOOGLE_YNAB_TRANSACTIONS_CALENDAR_ID?.trim() || process.env.GOOGLE_YNAB_CALENDAR_ID?.trim() || "",
      process.env.YNAB_TRANSACTIONS_CALENDAR_NAME?.trim() || process.env.YNAB_CALENDAR_NAME?.trim() || "YNAB Transactions",
    ),
    resolveCalendarMapping(
      settings,
      "moneyScheduledCalendarId",
      process.env.GOOGLE_YNAB_SCHEDULED_CALENDAR_ID?.trim() || "",
      process.env.YNAB_SCHEDULED_CALENDAR_NAME?.trim() || "YNAB Scheduled",
    ),
  ]);

  return [transactions, scheduled].filter((value): value is YnabCalendarMapping => Boolean(value?.calendarId));
}

function normalizeCalendarEvent(event: Record<string, unknown>, mapping: YnabCalendarMapping): YnabCalendarEvent {
  const description = String(event.description || "");
  const values = parseKeyValueLines(description);
  const metadata = parseMetadata(description);
  const amount = parseAmount(values.amount || "0");
  const lifecycle = values.status === "scheduled" ? "scheduled" : "posted";
  const clearedState = (values.cleared?.toLowerCase() || (lifecycle === "scheduled" ? "scheduled" : "uncleared")) as YnabCalendarEvent["clearedState"];

  return {
    id: String(event.id || ""),
    syncKey: metadata[`${METADATA_PREFIX}sync_key`] || "",
    ynabTransactionId: metadata[`${METADATA_PREFIX}ynab_transaction_id`] || "",
    ynabScheduledTransactionId: metadata[`${METADATA_PREFIX}ynab_scheduled_transaction_id`] || "",
    calendarEventId: String(event.id || ""),
    calendarId: mapping.calendarId,
    calendarName: mapping.calendarName,
    title: String(event.summary || values.title || "YNAB transaction"),
    date: values.date || String((event.start as { date?: string })?.date || ""),
    amount,
    direction: amount >= 0 ? "income" : "expense",
    payee: values.payee || values.title || "YNAB transaction",
    category: values.category || "Uncategorized",
    account: values.account || "Unknown account",
    lifecycle,
    clearedState,
    pending: clearedState === "uncleared",
    notes: values.memo || "",
    sourceMetadata: {
      provider: "ynab",
      sourceOfTruth: "ynab",
      ownershipState: (metadata[`${METADATA_PREFIX}ownership_state`] as MoneyCalendarOwnershipState) || "ynab_authoritative",
    },
    lastSyncedAt: metadata[`${METADATA_PREFIX}last_synced_at`] || "",
  };
}

async function listYnabCalendarItems(mappings: YnabCalendarMapping[]) {
  if (!mappings.length) {
    return { items: [] as YnabCalendarEvent[], providerStatus: "not_connected" as const, providerDetail: "No YNAB output calendar is configured yet." };
  }

  const results = await Promise.all(
    mappings.map(async (mapping) => {
      const result = await runGoogleCalendarBridge("list-events", {
        calendarId: mapping.calendarId,
        maxResults: Number(process.env.JARBIS_YNAB_CALENDAR_MAX_RESULTS || 5000),
      });

      return { mapping, result };
    }),
  );

  const successfulItems: YnabCalendarEvent[] = [];
  const failures = results.filter(({ result }) => !result.ok);

  for (const { mapping, result } of results) {
    if (!result.ok) {
      continue;
    }
    const items = Array.isArray(result.events) ? result.events.map((event) => normalizeCalendarEvent(event, mapping)) : [];
    successfulItems.push(...items);
  }

  if (!successfulItems.length && failures.length === results.length) {
    return {
      items: [] as YnabCalendarEvent[],
      providerStatus: "not_connected" as const,
      providerDetail: String(failures[0]?.result.error || "Google Calendar could not be reached for the YNAB output calendars."),
    };
  }

  return {
    items: successfulItems.sort((left, right) => right.date.localeCompare(left.date)),
    providerStatus: "connected" as const,
    providerDetail: failures.length
      ? "One YNAB output calendar loaded, but another could not be read. Check Google Calendar access and calendar ids."
      : "YNAB posted and scheduled calendar events are available in Jarbis and can be filtered alongside other planning data.",
  };
}

export async function getMoneyCalendarDashboard(): Promise<MoneyCalendarDashboard> {
  const store = await readSyncStore();
  const records = Array.isArray(store.records) ? store.records.map((record) => normalizeRecord(record)) : [];
  const jobs = Array.isArray(store.jobs) ? store.jobs.map((job) => normalizeJob(job)).sort((left, right) => right.completedAt.localeCompare(left.completedAt)) : [];
  const mappings = await resolveMoneyCalendarMappings();
  const calendarData = await listYnabCalendarItems(mappings);
  const lastSyncedAt = [jobs[0]?.completedAt || "", ...records.map((record) => record.lastSyncedAt)].filter(Boolean).sort().at(-1) || "";

  return {
    settings: buildSettings(),
    mapping: mappings[0] ? { ...mappings[0], lastSyncedAt } : null,
    mappings: mappings.map((mapping) => ({ ...mapping, lastSyncedAt })),
    items: calendarData.items,
    records,
    jobs,
    lastSyncedAt,
    providerStatus: calendarData.providerStatus,
    providerDetail: calendarData.providerDetail,
  };
}

export async function runYnabCalendarSync() {
  const runtime = getRuntimeEnvironment();
  const projectRoot = runtime.roots.project;
  const preferredPython = join(projectRoot, "venv", "bin", "python3");
  const scriptPath = join(projectRoot, "scripts", "sync_ynab_to_gcal.py");
  const attempts = [preferredPython, "python3"];

  let lastError = "YNAB calendar sync failed.";

  for (const python of attempts) {
    const result = await new Promise<{ code: number | null; stdout: string; stderr: string }>((resolve) => {
      const child = spawn(python, [scriptPath], {
        cwd: projectRoot,
        env: {
          ...process.env,
          PYTHONPATH: [projectRoot, process.env.PYTHONPATH].filter(Boolean).join(delimiter),
        },
        stdio: ["ignore", "pipe", "pipe"],
      });

      let stdout = "";
      let stderr = "";

      child.stdout.on("data", (data) => {
        stdout += data.toString();
      });

      child.stderr.on("data", (data) => {
        stderr += data.toString();
      });

      child.on("close", (code) => {
        resolve({ code, stdout, stderr });
      });

      child.on("error", (error) => {
        resolve({ code: 1, stdout: "", stderr: error.message });
      });
    });

    if (result.code === 0) {
      return {
        ok: true,
        output: result.stdout.trim(),
        dashboard: await getMoneyCalendarDashboard(),
      };
    }

    lastError = result.stderr || result.stdout || lastError;
  }

  return {
    ok: false,
    error: lastError,
    dashboard: await getMoneyCalendarDashboard(),
  };
}
