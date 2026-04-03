import type { WebPushSubscriptionData } from "@/lib/types";

export const notificationServiceWorkerPath = "/task-reminders-sw.js";

export type BrowserNotificationSupport = {
  notifications: boolean;
  serviceWorker: boolean;
  pushManager: boolean;
};

export function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);

  for (let index = 0; index < rawData.length; index += 1) {
    outputArray[index] = rawData.charCodeAt(index);
  }

  return outputArray;
}

export function isWebPushSubscriptionData(value: unknown): value is WebPushSubscriptionData {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as WebPushSubscriptionData;
  return Boolean(
    candidate.endpoint &&
    candidate.keys &&
    typeof candidate.keys.auth === "string" &&
    typeof candidate.keys.p256dh === "string",
  );
}

export function getBrowserNotificationSupport(): BrowserNotificationSupport {
  if (typeof window === "undefined") {
    return {
      notifications: false,
      serviceWorker: false,
      pushManager: false,
    };
  }

  return {
    notifications: "Notification" in window,
    serviceWorker: "serviceWorker" in navigator,
    pushManager: "PushManager" in window,
  };
}

export function getBrowserNotificationPermission() {
  const support = getBrowserNotificationSupport();
  if (!support.notifications || typeof window === "undefined") {
    return "unsupported" as const;
  }

  return Notification.permission;
}

export function supportsBrowserNotifications() {
  const support = getBrowserNotificationSupport();
  return support.notifications && support.serviceWorker && support.pushManager;
}

export function describeNotificationPermissionRecovery() {
  return "Notifications are blocked. Re-enable them from the browser site settings near the address bar, allow Notifications for this site, then reload Jarbis.";
}

export async function registerNotificationServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    throw new Error("Service workers are not available in this browser.");
  }

  return navigator.serviceWorker.register(notificationServiceWorkerPath);
}
