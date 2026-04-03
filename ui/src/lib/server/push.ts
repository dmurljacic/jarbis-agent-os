import { createHash, randomUUID } from "node:crypto";
import webpush from "web-push";
import type { PushSubscriptionRecord, Task, WebPushSubscriptionData } from "@/lib/types";
import { getPersistenceAdapter } from "@/lib/server/persistence";
import { listTasks, saveNotificationPreferences, saveTasks } from "@/lib/server/store";

type PushSubscriptionsFile = {
  subscriptions: PushSubscriptionRecord[];
};

type ReminderProcessSummary = {
  ok: boolean;
  configured: boolean;
  dryRun: boolean;
  dueTasks: number;
  activeSubscriptions: number;
  notificationsSent: number;
  tasksAdvanced: number;
  subscriptionsDisabled: number;
  skippedTasks: number;
  error?: string;
};

const pushPersistence = getPersistenceAdapter();

function nowIso() {
  return new Date().toISOString();
}

function getVapidConfig() {
  return {
    publicKey: process.env.VAPID_PUBLIC_KEY?.trim() || process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || "",
    privateKey: process.env.VAPID_PRIVATE_KEY?.trim() || "",
    subject: process.env.VAPID_SUBJECT?.trim() || "",
  };
}

export function getPushConfigurationStatus() {
  const config = getVapidConfig();
  return {
    configured: Boolean(config.publicKey && config.privateKey && config.subject),
    ...config,
  };
}

function ensureWebPushConfigured() {
  const config = getPushConfigurationStatus();
  if (!config.configured) {
    throw new Error("Web push is not configured. Set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT.");
  }

  webpush.setVapidDetails(config.subject, config.publicKey, config.privateKey);
  return config;
}

function fingerprintSubscription(subscription: WebPushSubscriptionData) {
  return createHash("sha256")
    .update(`${subscription.endpoint}:${subscription.keys.p256dh}:${subscription.keys.auth}`)
    .digest("hex");
}

function normalizeSubscriptionRecord(input: Partial<PushSubscriptionRecord> & { subscription: WebPushSubscriptionData }): PushSubscriptionRecord {
  const timestamp = nowIso();
  return {
    id: input.id || randomUUID(),
    subscription: input.subscription,
    userAgent: input.userAgent || "",
    deviceLabel: input.deviceLabel || "Jarbis device",
    createdAt: input.createdAt || timestamp,
    updatedAt: input.updatedAt || timestamp,
    lastSuccessAt: input.lastSuccessAt || "",
    lastFailureAt: input.lastFailureAt || "",
    failureReason: input.failureReason || "",
    disabledAt: input.disabledAt || "",
  };
}

async function readSubscriptions() {
  const file = await pushPersistence.readDocument<PushSubscriptionsFile & { items?: PushSubscriptionRecord[] }>("pushSubscriptions", { subscriptions: [] });
  const rawItems = Array.isArray(file.subscriptions) ? file.subscriptions : Array.isArray(file.items) ? file.items : [];
  return rawItems.map((item) => normalizeSubscriptionRecord(item));
}

async function writeSubscriptions(items: PushSubscriptionRecord[]) {
  await pushPersistence.writeDocument("pushSubscriptions", { subscriptions: items });
}

export async function listPushSubscriptions() {
  return readSubscriptions();
}

export async function findPushSubscription(endpoint: string) {
  const items = await readSubscriptions();
  return items.find((item) => item.subscription.endpoint === endpoint) || null;
}

export async function savePushSubscription(input: {
  subscription: WebPushSubscriptionData;
  userAgent?: string;
  deviceLabel?: string;
}) {
  const items = await readSubscriptions();
  const fingerprint = fingerprintSubscription(input.subscription);
  const existing = items.find((item) => fingerprintSubscription(item.subscription) === fingerprint || item.subscription.endpoint === input.subscription.endpoint);
  const next = normalizeSubscriptionRecord({
    ...existing,
    subscription: input.subscription,
    userAgent: input.userAgent || existing?.userAgent || "",
    deviceLabel: input.deviceLabel || existing?.deviceLabel || "Jarbis device",
    updatedAt: nowIso(),
    disabledAt: "",
    failureReason: "",
  });

  const merged = existing
    ? items.map((item) => (item.id === existing.id ? next : item))
    : [...items, next];
  await writeSubscriptions(merged);
  return next;
}

export async function removePushSubscription(endpoint: string) {
  const items = await readSubscriptions();
  const next = items.filter((item) => item.subscription.endpoint !== endpoint);
  await writeSubscriptions(next);
  return { removed: items.length - next.length };
}

function nextReminderForRepeat(task: Task) {
  if (!task.reminderAt || task.repeatReminder === "none") {
    return "";
  }

  const next = new Date(task.reminderAt);
  if (Number.isNaN(next.getTime())) {
    return "";
  }

  next.setDate(next.getDate() + (task.repeatReminder === "daily" ? 1 : 7));
  const year = next.getFullYear();
  const month = `${next.getMonth() + 1}`.padStart(2, "0");
  const day = `${next.getDate()}`.padStart(2, "0");
  const hours = `${next.getHours()}`.padStart(2, "0");
  const minutes = `${next.getMinutes()}`.padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

function buildTaskPushPayload(task: Task) {
  return {
    title: `Reminder: ${task.title}`,
    body: task.description || "You said you would do this.",
    path: "/tasks",
    tag: `task:${task.id}:${task.reminderAt}`,
    taskId: task.id,
    availableActions: {
      doNow: true,
      snoozeOptions: ["15m", "1h", "tomorrow"],
      reschedule: true,
    },
    notificationActions: [
      { action: "do_now", title: "Do now" },
      { action: "snooze_15m", title: "Snooze 15 min" },
      { action: "reschedule", title: "Reschedule" },
    ],
  };
}

function buildSettingsTestPushPayload(path = "/settings?panel=notifications") {
  return {
    title: "Jarbis notifications are active",
    body: "This is a test push notification from your Settings panel.",
    path,
    tag: "jarbis-notification-test",
    notificationActions: [{ action: "open", title: "Open Jarbis" }],
  };
}

function isSubscriptionGone(error: unknown) {
  if (!(error instanceof Error)) {
    return false;
  }

  return /404|410|gone|expired/i.test(error.message);
}

export async function processDueTaskPushReminders(options?: { dryRun?: boolean }): Promise<ReminderProcessSummary> {
  const dryRun = Boolean(options?.dryRun);

  try {
    ensureWebPushConfigured();
  } catch (error) {
    return {
      ok: false,
      configured: false,
      dryRun,
      dueTasks: 0,
      activeSubscriptions: 0,
      notificationsSent: 0,
      tasksAdvanced: 0,
      subscriptionsDisabled: 0,
      skippedTasks: 0,
      error: error instanceof Error ? error.message : "Push is not configured.",
    };
  }

  const [tasks, subscriptions] = await Promise.all([listTasks(), readSubscriptions()]);
  const now = nowIso().slice(0, 16);
  const activeSubscriptions = subscriptions.filter((item) => !item.disabledAt);
  const dueTasks = tasks.filter((task) => task.status !== "done" && task.reminderAt && task.reminderAt <= now && task.lastPushReminderAt !== task.reminderAt);

  let notificationsSent = 0;
  let tasksAdvanced = 0;
  let subscriptionsDisabled = 0;
  let skippedTasks = 0;

  const nextTasks = [...tasks];
  const nextSubscriptions = [...subscriptions];

  for (const task of dueTasks) {
    if (!activeSubscriptions.length) {
      skippedTasks += 1;
      continue;
    }

    let taskDelivered = false;

    for (const subscription of activeSubscriptions) {
      if (subscription.disabledAt) {
        continue;
      }

      if (dryRun) {
        notificationsSent += 1;
        taskDelivered = true;
        continue;
      }

      try {
        await sendPushNotification(subscription.subscription, buildTaskPushPayload(task));

        notificationsSent += 1;
        taskDelivered = true;

        const index = nextSubscriptions.findIndex((item) => item.id === subscription.id);
        if (index >= 0) {
          nextSubscriptions[index] = {
            ...nextSubscriptions[index],
            lastSuccessAt: nowIso(),
            updatedAt: nowIso(),
            failureReason: "",
          };
        }
      } catch (error) {
        const index = nextSubscriptions.findIndex((item) => item.id === subscription.id);
        if (index >= 0) {
          nextSubscriptions[index] = {
            ...nextSubscriptions[index],
            lastFailureAt: nowIso(),
            updatedAt: nowIso(),
            failureReason: error instanceof Error ? error.message : "Push delivery failed.",
            disabledAt: isSubscriptionGone(error) ? nowIso() : nextSubscriptions[index].disabledAt,
          };
          if (isSubscriptionGone(error)) {
            subscriptionsDisabled += 1;
          }
        }
      }
    }

    if (!taskDelivered) {
      skippedTasks += 1;
      continue;
    }

    const nextReminderAt = nextReminderForRepeat(task);
    const taskIndex = nextTasks.findIndex((item) => item.id === task.id);
    if (taskIndex >= 0) {
      nextTasks[taskIndex] = {
        ...nextTasks[taskIndex],
        reminderAt: nextReminderAt || nextTasks[taskIndex].reminderAt,
        lastPushReminderAt: task.reminderAt,
        status: nextReminderAt ? "scheduled" : nextTasks[taskIndex].status,
      };
      tasksAdvanced += 1;
    }
  }

  if (!dryRun) {
    if (tasksAdvanced > 0) {
      await saveTasks(nextTasks);
    }
    await writeSubscriptions(nextSubscriptions);
  }

  return {
    ok: true,
    configured: true,
    dryRun,
    dueTasks: dueTasks.length,
    activeSubscriptions: activeSubscriptions.length,
    notificationsSent,
    tasksAdvanced,
    subscriptionsDisabled,
    skippedTasks,
  };
}

export function queueDueTaskPushProcessing() {
  void processDueTaskPushReminders().catch(() => {
    // Keep reminder delivery best-effort during normal app usage.
  });
}

export async function sendPushNotification(
  subscription: WebPushSubscriptionData,
  payload: Record<string, unknown>,
) {
  ensureWebPushConfigured();
  await webpush.sendNotification(subscription, JSON.stringify(payload), {
    TTL: 60,
    urgency: "high",
  });
}

export async function sendSettingsTestPushNotification(input: {
  endpoint: string;
  path?: string;
}) {
  const endpoint = input.endpoint.trim();
  if (!endpoint) {
    throw new Error("A push subscription endpoint is required.");
  }

  const items = await readSubscriptions();
  const existing = items.find((item) => item.subscription.endpoint === endpoint);
  if (!existing) {
    throw new Error("No saved push subscription matched this browser. Re-enable notifications and try again.");
  }

  const nextItems = [...items];
  const index = nextItems.findIndex((item) => item.id === existing.id);

  try {
    await sendPushNotification(existing.subscription, buildSettingsTestPushPayload(input.path));

    if (index >= 0) {
      nextItems[index] = {
        ...nextItems[index],
        lastSuccessAt: nowIso(),
        updatedAt: nowIso(),
        failureReason: "",
        disabledAt: "",
      };
      await writeSubscriptions(nextItems);
    }

    await saveNotificationPreferences({ enabled: true, lastTestedAt: nowIso() });
    return { ok: true as const };
  } catch (error) {
    if (index >= 0) {
      nextItems[index] = {
        ...nextItems[index],
        lastFailureAt: nowIso(),
        updatedAt: nowIso(),
        failureReason: error instanceof Error ? error.message : "Push delivery failed.",
        disabledAt: isSubscriptionGone(error) ? nowIso() : nextItems[index].disabledAt,
      };
      await writeSubscriptions(nextItems);
    }
    throw error;
  }
}
