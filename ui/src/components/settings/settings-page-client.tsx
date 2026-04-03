"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Send } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { apiFetch, jsonRequest } from "@/lib/api";
import {
  describeNotificationPermissionRecovery,
  getBrowserNotificationPermission,
  getBrowserNotificationSupport,
  isWebPushSubscriptionData,
  registerNotificationServiceWorker,
  supportsBrowserNotifications,
  urlBase64ToUint8Array,
} from "@/lib/push";
import type {
  FeatureFlagUpdateInput,
  IntegrationConfig,
  IntegrationStatus,
  NotificationPermissionState,
  ResolvedFeatureFlag,
  SettingsData,
} from "@/lib/types";

type NotificationRuntimeState = "loading" | "unsupported" | "disabled" | "enabled" | "permission_denied";
type PushSubscriptionState = "loading" | "unsupported" | "unconfigured" | "ready" | "subscribed";
type FeedbackTone = "success" | "error" | "neutral";

function nowIso() {
  return new Date().toISOString();
}

function notificationStatusLabel(status: NotificationRuntimeState) {
  if (status === "loading") {
    return "Checking browser notification support...";
  }
  if (status === "unsupported") {
    return "This browser does not expose the full Notification, Service Worker, and PushManager stack Jarbis expects.";
  }
  if (status === "permission_denied") {
    return "Notifications are blocked for this site until you re-enable them in the browser.";
  }
  if (status === "enabled") {
    return "Browser notifications are active for this Jarbis session.";
  }
  return "Browser notifications are currently turned off for this browser.";
}

function pushStatusLabel(status: PushSubscriptionState) {
  if (status === "loading") {
    return "Checking push subscription status...";
  }
  if (status === "unsupported") {
    return "Push is unavailable in this browser.";
  }
  if (status === "unconfigured") {
    return "Foreground notifications can work locally, but background push still needs VAPID configuration.";
  }
  if (status === "subscribed") {
    return "This browser is subscribed for real web push delivery.";
  }
  return "This browser is ready to subscribe for real web push delivery.";
}

function statusBadgeForNotifications(status: NotificationRuntimeState) {
  if (status === "enabled") {
    return "connected" as const;
  }
  if (status === "permission_denied") {
    return "watch" as const;
  }
  if (status === "loading") {
    return "pending" as const;
  }
  return "not_connected" as const;
}

function statusBadgeForPush(status: PushSubscriptionState) {
  if (status === "subscribed") {
    return "connected" as const;
  }
  if (status === "loading") {
    return "pending" as const;
  }
  if (status === "ready") {
    return "active" as const;
  }
  return "not_connected" as const;
}

export function SettingsPageClient({
  initialSettings,
  initialFeatureFlags,
  persistenceSummary,
}: {
  initialSettings: SettingsData;
  initialFeatureFlags: ResolvedFeatureFlag[];
  persistenceSummary: {
    driver: string;
    dataRoot: string;
    tempRoot: string;
    pocketbaseUrl: string;
  };
}) {
  const [settings, setSettings] = useState(initialSettings);
  const [featureFlags, setFeatureFlags] = useState(initialFeatureFlags);
  const [message, setMessage] = useState("");
  const [featureFlagMessage, setFeatureFlagMessage] = useState("");
  const [testMessages, setTestMessages] = useState<Record<string, string>>({});
  const [messageTone, setMessageTone] = useState<FeedbackTone>("neutral");
  const [featureFlagTone, setFeatureFlagTone] = useState<FeedbackTone>("neutral");
  const [saving, setSaving] = useState(false);
  const [savingFeatureFlags, setSavingFeatureFlags] = useState(false);
  const [testingKey, setTestingKey] = useState<string | null>(null);

  const [notificationMessage, setNotificationMessage] = useState("");
  const [notificationTone, setNotificationTone] = useState<FeedbackTone>("neutral");
  const [notificationBusy, setNotificationBusy] = useState<null | "enable" | "disable" | "foreground_test" | "push_test">(null);
  const [notificationPermission, setNotificationPermission] = useState<"loading" | NotificationPermissionState>("loading");
  const [notificationStatus, setNotificationStatus] = useState<NotificationRuntimeState>("loading");
  const [pushSubscriptionState, setPushSubscriptionState] = useState<PushSubscriptionState>("loading");
  const [pushConfigured, setPushConfigured] = useState(false);
  const [pushPublicKey, setPushPublicKey] = useState("");
  const [subscriptionEndpoint, setSubscriptionEndpoint] = useState("");
  const [supportState, setSupportState] = useState(() => ({
    notifications: false,
    serviceWorker: false,
    pushManager: false,
  }));

  function setLocalNotificationPreferences(input: Partial<SettingsData["notifications"]>) {
    setSettings((current) => ({
      ...current,
      notifications: {
        ...current.notifications,
        ...input,
      },
    }));
  }

  function setNotificationFeedback(nextMessage: string, tone: FeedbackTone) {
    setNotificationMessage(nextMessage);
    setNotificationTone(tone);
  }

  async function saveAll() {
    try {
      setSaving(true);
      const saved = await apiFetch<SettingsData>("/api/settings", jsonRequest(settings, { method: "PUT" }));
      setSettings(saved);
      setMessage("Settings saved.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save settings.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  async function saveFeatureFlags() {
    try {
      setSavingFeatureFlags(true);
      const payload: { flags: FeatureFlagUpdateInput[] } = {
        flags: featureFlags.map((flag) => ({
          key: flag.key,
          enabled: flag.enabled,
        })),
      };
      const saved = await apiFetch<ResolvedFeatureFlag[]>("/api/feature-flags", jsonRequest(payload, { method: "PUT" }));
      setFeatureFlags(saved);
      setFeatureFlagMessage("Feature flags saved.");
      setFeatureFlagTone("success");
    } catch (error) {
      setFeatureFlagMessage(error instanceof Error ? error.message : "Failed to save feature flags.");
      setFeatureFlagTone("error");
    } finally {
      setSavingFeatureFlags(false);
    }
  }

  async function testIntegration(integration: IntegrationConfig) {
    try {
      setTestingKey(integration.key);
      const result = await apiFetch<{ ok: boolean; status: IntegrationStatus; message: string }>(
        "/api/settings/test",
        jsonRequest({ key: integration.key, settings }, { method: "POST" }),
      );

      setSettings((current) => ({
        ...current,
        integrations: current.integrations.map((item) =>
          item.key === integration.key
            ? {
                ...item,
                status: result.status,
                lastTestedAt: new Date().toISOString(),
              }
            : item,
        ),
      }));
      setTestMessages((current) => ({ ...current, [integration.key]: result.message }));
    } catch (error) {
      setTestMessages((current) => ({
        ...current,
        [integration.key]: error instanceof Error ? error.message : "Failed to test integration.",
      }));
    } finally {
      setTestingKey(null);
    }
  }

  useEffect(() => {
    let cancelled = false;
    const support = getBrowserNotificationSupport();
    setSupportState(support);
    setNotificationPermission(getBrowserNotificationPermission());

    async function loadNotificationState() {
      try {
        const result = await apiFetch<{
          ok: true;
          configured: boolean;
          publicKey: string;
        }>("/api/notifications/subscribe");

        if (cancelled) {
          return;
        }

        setPushConfigured(result.configured);
        setPushPublicKey(result.publicKey?.trim() || "");

        if (!supportsBrowserNotifications()) {
          setNotificationStatus("unsupported");
          setPushSubscriptionState("unsupported");
          return;
        }

        const permission = getBrowserNotificationPermission();
        setNotificationPermission(permission);

        const registration = await registerNotificationServiceWorker();
        const existingSubscription = await registration.pushManager.getSubscription();
        const hasPermission = permission === "granted";
        const enabled = settings.notifications.enabled && hasPermission;

        if (!cancelled) {
          setSubscriptionEndpoint(existingSubscription?.endpoint || "");
          setNotificationStatus(
            permission === "denied"
              ? "permission_denied"
              : enabled
                ? "enabled"
                : "disabled",
          );
          setPushSubscriptionState(
            result.configured
              ? existingSubscription
                ? "subscribed"
                : "ready"
              : "unconfigured",
          );
        }
      } catch {
        if (!cancelled) {
          if (!supportsBrowserNotifications()) {
            setNotificationStatus("unsupported");
            setPushSubscriptionState("unsupported");
          } else {
            setNotificationStatus("disabled");
            setPushSubscriptionState("ready");
          }
        }
      }
    }

    void loadNotificationState();

    return () => {
      cancelled = true;
    };
  }, [settings.notifications.enabled]);

  async function enableNotifications() {
    if (!supportsBrowserNotifications()) {
      setNotificationStatus("unsupported");
      setPushSubscriptionState("unsupported");
      setNotificationFeedback("This browser does not support the full notification stack Jarbis uses.", "error");
      return;
    }

    try {
      setNotificationBusy("enable");
      const registration = await registerNotificationServiceWorker();
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);

      if (permission !== "granted") {
        const result = await apiFetch<{ preferences: SettingsData["notifications"] }>(
          "/api/notifications/unsubscribe",
          jsonRequest(
            {
              endpoint: subscriptionEndpoint,
              preferences: {
                enabled: false,
                lastPermission: permission,
              },
            },
            { method: "POST" },
          ),
        );

        setLocalNotificationPreferences(result.preferences);
        setNotificationStatus(permission === "denied" ? "permission_denied" : "disabled");
        setPushSubscriptionState(pushConfigured ? "ready" : "unconfigured");
        setNotificationFeedback(
          permission === "denied"
            ? describeNotificationPermissionRecovery()
            : "Notification permission was not granted.",
          permission === "denied" ? "error" : "neutral",
        );
        return;
      }

      let nextEndpoint = "";
      let nextPushState: PushSubscriptionState = pushConfigured ? "ready" : "unconfigured";
      let requestBody: Record<string, unknown> = {
        preferences: {
          enabled: true,
          lastPermission: permission,
        },
      };

      if (pushConfigured && pushPublicKey) {
        const existingSubscription = await registration.pushManager.getSubscription();
        const subscription =
          existingSubscription ||
          (await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(pushPublicKey),
          }));
        const payload = subscription.toJSON();
        if (!isWebPushSubscriptionData(payload)) {
          throw new Error("The browser returned an invalid push subscription.");
        }

        nextEndpoint = payload.endpoint;
        nextPushState = "subscribed";
        requestBody = {
          ...requestBody,
          subscription: payload,
          userAgent: navigator.userAgent,
          deviceLabel: "Jarbis browser",
        };
      }

      const result = await apiFetch<{ preferences: SettingsData["notifications"] }>(
        "/api/notifications/subscribe",
        jsonRequest(requestBody, { method: "POST" }),
      );

      setLocalNotificationPreferences(result.preferences);
      setNotificationStatus("enabled");
      setPushSubscriptionState(nextPushState);
      setSubscriptionEndpoint(nextEndpoint);
      setNotificationFeedback(
        nextPushState === "subscribed"
          ? "Browser notifications are enabled and this browser is subscribed for push."
          : "Browser notifications are enabled. Add VAPID keys if you also want background push delivery.",
        "success",
      );
    } catch (error) {
      setNotificationStatus("disabled");
      setPushSubscriptionState(pushConfigured ? "ready" : "unconfigured");
      setNotificationFeedback(error instanceof Error ? error.message : "Could not enable notifications.", "error");
    } finally {
      setNotificationBusy(null);
    }
  }

  async function disableNotifications() {
    if (!supportsBrowserNotifications()) {
      setNotificationStatus("unsupported");
      setPushSubscriptionState("unsupported");
      return;
    }

    try {
      setNotificationBusy("disable");
      const registration = await registerNotificationServiceWorker();
      const existingSubscription = await registration.pushManager.getSubscription();
      const endpoint = existingSubscription?.endpoint || subscriptionEndpoint;

      const result = await apiFetch<{ preferences: SettingsData["notifications"] }>(
        "/api/notifications/unsubscribe",
        jsonRequest(
          {
            endpoint,
            preferences: {
              enabled: false,
              lastPermission: getBrowserNotificationPermission(),
            },
          },
          { method: "POST" },
        ),
      );

      if (existingSubscription) {
        await existingSubscription.unsubscribe();
      }

      setLocalNotificationPreferences(result.preferences);
      setSubscriptionEndpoint("");
      setNotificationStatus("disabled");
      setPushSubscriptionState(pushConfigured ? "ready" : "unconfigured");
      setNotificationFeedback("Browser notifications are disabled for this browser.", "success");
    } catch (error) {
      setNotificationFeedback(error instanceof Error ? error.message : "Could not disable notifications.", "error");
    } finally {
      setNotificationBusy(null);
    }
  }

  async function sendForegroundTestNotification() {
    if (!supportsBrowserNotifications()) {
      setNotificationFeedback("This browser does not support the full notification stack Jarbis uses.", "error");
      return;
    }

    if (notificationPermission !== "granted") {
      setNotificationFeedback("Enable notifications first so Jarbis can show the test notification.", "error");
      return;
    }

    try {
      setNotificationBusy("foreground_test");
      const registration = await registerNotificationServiceWorker();
      await registration.showNotification("Jarbis browser notifications are working", {
        body: "This is a local foreground test while the app is open.",
        tag: "jarbis-foreground-notification-test",
        data: {
          url: "/settings?panel=notifications",
          taskId: "",
        },
      });

      setLocalNotificationPreferences({ lastTestedAt: nowIso() });
      setNotificationFeedback("Sent a local test notification. Click it to reopen Jarbis Settings.", "success");
    } catch (error) {
      setNotificationFeedback(error instanceof Error ? error.message : "Could not send the local test notification.", "error");
    } finally {
      setNotificationBusy(null);
    }
  }

  async function sendPushTestNotification() {
    if (!subscriptionEndpoint) {
      setNotificationFeedback("This browser is not subscribed yet. Enable notifications first.", "error");
      return;
    }

    try {
      setNotificationBusy("push_test");
      await apiFetch<{ ok: true }>(
        "/api/notifications/test",
        jsonRequest(
          {
            endpoint: subscriptionEndpoint,
            path: "/settings?panel=notifications",
          },
          { method: "POST" },
        ),
      );

      setLocalNotificationPreferences({ lastTestedAt: nowIso() });
      setNotificationFeedback("Sent a real push test to this browser subscription.", "success");
    } catch (error) {
      setNotificationFeedback(error instanceof Error ? error.message : "Could not send the test push notification.", "error");
    } finally {
      setNotificationBusy(null);
    }
  }

  const notificationsChecked = notificationStatus === "enabled";
  const primaryNotificationDescription = notificationStatusLabel(notificationStatus);
  const primaryPushDescription = pushStatusLabel(pushSubscriptionState);

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Settings"
        title="General settings and integrations"
        description="This page gives Jarbis a backend-ready settings foundation for general preferences, agents, storage, notifications, and future external integrations."
        actions={<Button onClick={saveAll} disabled={saving}>{saving ? "Saving..." : "Save settings"}</Button>}
      />

      <section className="grid gap-6 xl:grid-cols-2">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">General</CardTitle>
            <CardDescription>Simple app-wide preferences used by planning and scheduling modules.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-3">
            <label className="space-y-2 text-sm">
              <span className="font-medium">Assistant name</span>
              <Input value={settings.general.assistantName} onChange={(event) => setSettings({ ...settings, general: { ...settings.general, assistantName: event.target.value } })} />
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">Timezone</span>
              <Input value={settings.general.timezone} onChange={(event) => setSettings({ ...settings, general: { ...settings.general, timezone: event.target.value } })} />
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">Week starts on</span>
              <Input value={settings.general.weekStartsOn} onChange={(event) => setSettings({ ...settings, general: { ...settings.general, weekStartsOn: event.target.value } })} />
            </label>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Agents</CardTitle>
            <CardDescription>Feature flags for specialized assistant flows.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            {Object.entries(settings.agents).map(([key, value]) => (
              <label key={key} className="flex items-center justify-between rounded-2xl border border-border bg-background px-4 py-3 text-sm">
                <span className="font-medium capitalize">{key}</span>
                <input
                  type="checkbox"
                  checked={value}
                  onChange={(event) =>
                    setSettings({
                      ...settings,
                      agents: {
                        ...settings.agents,
                        [key]: event.target.checked,
                      },
                    })
                  }
                />
              </label>
            ))}
          </CardContent>
        </Card>
      </section>

      <section>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-2">
                <CardTitle className="text-xl">Feature flags</CardTitle>
                <CardDescription>
                  Lightweight rollout controls for new Builder-driven features. Stored values can live in PocketBase or local JSON, and `JARBIS_FEATURE_FLAG_*` env overrides win when present.
                </CardDescription>
              </div>
              <Button variant="outline" onClick={saveFeatureFlags} disabled={savingFeatureFlags}>
                {savingFeatureFlags ? "Saving..." : "Save feature flags"}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {featureFlags.map((flag) => (
              <label key={flag.key} className="flex flex-col gap-3 rounded-2xl border border-border bg-background px-4 py-4 text-sm lg:flex-row lg:items-start lg:justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{flag.key}</span>
                    <StatusBadge status={flag.enabled ? "included" : "excluded"} />
                    <span className="rounded-full border border-border px-2 py-1 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                      {flag.scope || "global"}
                    </span>
                  </div>
                  <p className="text-muted-foreground">{flag.description || "No description yet."}</p>
                  <p className="text-xs text-muted-foreground">
                    Source: {flag.source}. Env override: <code>{flag.envVarName}</code>. Default: {flag.defaultEnabled ? "enabled" : "disabled"}.
                  </p>
                  {flag.source === "env" ? (
                    <p className="text-xs text-amber-700">This flag is currently managed by an environment variable, so UI changes will not take effect until that override is removed.</p>
                  ) : null}
                </div>
                <input
                  type="checkbox"
                  checked={flag.enabled}
                  disabled={savingFeatureFlags || flag.source === "env"}
                  onChange={(event) =>
                    setFeatureFlags((current) =>
                      current.map((item) => (item.key === flag.key ? { ...item, enabled: event.target.checked, source: "stored" } : item)),
                    )
                  }
                />
              </label>
            ))}

            <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
              Add future flags by registering them in <code>ui/src/lib/server/feature-flags.ts</code>, wrapping the target route or service with the helper, and optionally exposing the flag here for runtime control.
            </div>

            {featureFlagMessage ? <FeedbackMessage tone={featureFlagTone} message={featureFlagMessage} /> : null}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.8fr_1.2fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Data / storage</CardTitle>
            <CardDescription>Runtime storage is centralized behind one persistence layer, with JSON fallback and optional PocketBase durability.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="space-y-2 text-sm">
              <span className="font-medium">Active persistence driver</span>
              <Input value={persistenceSummary.driver} readOnly disabled />
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">Data root</span>
              <Input value={persistenceSummary.dataRoot} readOnly disabled />
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">Temp root</span>
              <Input value={persistenceSummary.tempRoot} readOnly disabled />
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">PocketBase target</span>
              <Input value={persistenceSummary.pocketbaseUrl} readOnly disabled />
            </label>
            <p className="text-sm text-muted-foreground">
              Tasks, reminders, push subscriptions, settings, and planner data all flow through the same storage adapter. Use `JARBIS_STORAGE_DRIVER=pocketbase` plus `POCKETBASE_URL` to switch from JSON files to durable PocketBase-backed documents.
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Integrations</CardTitle>
            <CardDescription>Every integration has a visible status, config schema, and save path even when full auth wiring is still mocked.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {settings.integrations.map((integration) => (
              <div key={integration.key} className="rounded-2xl border border-border bg-background p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-semibold">{integration.label}</h3>
                      <StatusBadge status={integration.status} />
                    </div>
                    <p className="text-sm text-muted-foreground">{integration.description}</p>
                  </div>
                  <Button variant="outline" onClick={() => void testIntegration(integration)} disabled={testingKey === integration.key}>
                    {testingKey === integration.key ? "Testing..." : "Test connection"}
                  </Button>
                </div>

                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {integration.fields.map((field) => (
                    <label key={field.key} className="space-y-2 text-sm">
                      <span className="font-medium">{field.label}</span>
                      {field.type === "checkbox" ? (
                        <input
                          type="checkbox"
                          checked={field.value === "true"}
                          onChange={(event) =>
                            setSettings((current) => ({
                              ...current,
                              integrations: current.integrations.map((item) =>
                                item.key === integration.key
                                  ? {
                                      ...item,
                                      fields: item.fields.map((entry) =>
                                        entry.key === field.key ? { ...entry, value: event.target.checked ? "true" : "false" } : entry,
                                      ),
                                    }
                                  : item,
                              ),
                            }))
                          }
                        />
                      ) : (
                        <Input
                          type={field.type}
                          value={field.value}
                          placeholder={field.placeholder}
                          onChange={(event) =>
                            setSettings((current) => ({
                              ...current,
                              integrations: current.integrations.map((item) =>
                                item.key === integration.key
                                  ? {
                                      ...item,
                                      fields: item.fields.map((entry) =>
                                        entry.key === field.key ? { ...entry, value: event.target.value } : entry,
                                      ),
                                    }
                                  : item,
                              ),
                            }))
                          }
                        />
                      )}
                    </label>
                  ))}
                </div>

                {testMessages[integration.key] ? <p className="mt-3 text-sm text-muted-foreground">{testMessages[integration.key]}</p> : null}
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      <section>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
              <div className="space-y-2">
                <CardTitle className="text-xl">Notifications</CardTitle>
                <CardDescription>
                  Start with a local foreground test while the app is open, then add real web push delivery through the service worker and VAPID keys.
                </CardDescription>
              </div>
              <StatusBadge status={statusBadgeForNotifications(notificationStatus)} />
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <label className="flex items-center justify-between rounded-2xl border border-border bg-background px-4 py-3 text-sm">
              <div className="space-y-1">
                <div className="font-medium">Enable browser notifications</div>
                <div className="text-muted-foreground">Permission is requested only after you turn this on.</div>
              </div>
              <input
                type="checkbox"
                checked={notificationsChecked}
                disabled={notificationBusy === "enable" || notificationBusy === "disable"}
                onChange={(event) => {
                  if (event.target.checked) {
                    void enableNotifications();
                  } else {
                    void disableNotifications();
                  }
                }}
              />
            </label>

            <div className="grid gap-3 lg:grid-cols-4">
              <div className="rounded-2xl border border-border bg-background p-4 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <div className="font-medium">Notifications</div>
                  <StatusBadge status={statusBadgeForNotifications(notificationStatus)} />
                </div>
                <p className="mt-2 text-muted-foreground">{primaryNotificationDescription}</p>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <div className="font-medium">Permission</div>
                  <StatusBadge status={notificationPermission === "granted" ? "connected" : notificationPermission === "denied" ? "watch" : notificationPermission === "loading" ? "pending" : "not_connected"} />
                </div>
                <p className="mt-2 text-muted-foreground">
                  {notificationPermission === "loading"
                    ? "Checking browser permission..."
                    : notificationPermission === "unsupported"
                      ? "Notification API is unavailable here."
                      : `Browser permission is ${notificationPermission}.`}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <div className="font-medium">Push</div>
                  <StatusBadge status={statusBadgeForPush(pushSubscriptionState)} />
                </div>
                <p className="mt-2 text-muted-foreground">{primaryPushDescription}</p>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4 text-sm">
                <div className="font-medium">Capabilities</div>
                <p className="mt-2 text-muted-foreground">
                  Notification: {supportState.notifications ? "yes" : "no"}
                  <br />
                  Service worker: {supportState.serviceWorker ? "yes" : "no"}
                  <br />
                  PushManager: {supportState.pushManager ? "yes" : "no"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button variant={notificationsChecked ? "outline" : "default"} onClick={() => void enableNotifications()} disabled={notificationBusy !== null || notificationStatus === "unsupported"}>
                <Bell className="mr-2 h-4 w-4" />
                {notificationBusy === "enable" ? "Enabling..." : "Enable notifications"}
              </Button>
              <Button variant="outline" onClick={() => void disableNotifications()} disabled={notificationBusy !== null || (!notificationsChecked && !subscriptionEndpoint)}>
                <BellOff className="mr-2 h-4 w-4" />
                {notificationBusy === "disable" ? "Disabling..." : "Disable notifications"}
              </Button>
              <Button variant="outline" onClick={() => void sendForegroundTestNotification()} disabled={notificationBusy !== null || notificationPermission !== "granted"}>
                <Send className="mr-2 h-4 w-4" />
                {notificationBusy === "foreground_test" ? "Sending..." : "Send Test Notification"}
              </Button>
              <Button variant="outline" onClick={() => void sendPushTestNotification()} disabled={notificationBusy !== null || pushSubscriptionState !== "subscribed"}>
                <Send className="mr-2 h-4 w-4" />
                {notificationBusy === "push_test" ? "Sending push..." : "Send Test Push"}
              </Button>
            </div>

            <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
              <div className="font-medium text-foreground">Current device status</div>
              <p className="mt-2">
                Active: {notificationsChecked ? "yes" : "no"}
                <br />
                Push configured: {pushConfigured ? "yes" : "no"}
                <br />
                Stored subscription: {subscriptionEndpoint ? "yes" : "no"}
              </p>
            </div>

            {notificationPermission === "denied" ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                {describeNotificationPermissionRecovery()}
              </div>
            ) : null}

            <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
              <div className="font-medium text-foreground">Troubleshooting</div>
              <p className="mt-2">Use `localhost` during local development. Service workers and push are allowed there.</p>
              <p className="mt-2">If push is unavailable but the local test works, check `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` on the server.</p>
              <p className="mt-2">If a notification click does not reopen Jarbis, refresh once so the latest service worker controls the page.</p>
            </div>

            {notificationMessage ? <FeedbackMessage tone={notificationTone} message={notificationMessage} /> : null}
          </CardContent>
        </Card>
      </section>

      {message ? <FeedbackMessage tone={messageTone} message={message} /> : null}
    </div>
  );
}
