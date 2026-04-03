/*
  Jarbis notification service worker.
  Local troubleshooting:
  - localhost is a secure context, so service workers and push can work locally
  - if a changed worker does not seem to load, refresh once and let the new worker activate
  - if test push does not arrive, confirm browser site permissions and VAPID env vars
*/

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

function buildActionUrl(payload, action) {
  const basePath = payload.path || "/tasks";
  if (!payload.taskId) {
    return basePath;
  }

  const params = new URLSearchParams({
    task: String(payload.taskId),
  });

  if (action === "do_now") {
    params.set("action", "do_now");
  } else if (action === "snooze_15m") {
    params.set("action", "snooze_15m");
  } else if (action === "snooze_1h") {
    params.set("action", "snooze_1h");
  } else if (action === "snooze_tomorrow") {
    params.set("action", "snooze_tomorrow");
  } else if (action === "reschedule") {
    params.set("action", "reschedule");
  }

  return `${basePath}?${params.toString()}`;
}

self.addEventListener("push", (event) => {
  if (!event.data) {
    return;
  }

  console.info("[jarbis-sw] push received");

  let payload = {
    title: "Jarbis reminder",
    body: "You have a task reminder.",
    path: "/tasks",
    tag: "jarbis-task-reminder",
    taskId: "",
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

  try {
    payload = {
      ...payload,
      ...event.data.json(),
    };
  } catch {
    console.warn("[jarbis-sw] push payload was not JSON; falling back to text");
    payload.body = event.data.text() || payload.body;
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      tag: payload.tag,
      actions: Array.isArray(payload.notificationActions) ? payload.notificationActions : [],
      data: {
        url: payload.path || "/tasks",
        taskId: payload.taskId || "",
      },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  const payload = event.notification?.data || {};
  const targetUrl = buildActionUrl(
    {
      path: payload.url || "/tasks",
      taskId: payload.taskId || "",
    },
    event.action || "",
  );

  event.notification.close();

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    }),
  );
});
