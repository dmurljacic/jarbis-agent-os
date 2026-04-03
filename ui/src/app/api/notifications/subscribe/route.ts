import { NextRequest, NextResponse } from "next/server";
import { isWebPushSubscriptionData, notificationServiceWorkerPath } from "@/lib/push";
import type { NotificationPermissionState } from "@/lib/types";
import { getPushConfigurationStatus, savePushSubscription } from "@/lib/server/push";
import { saveNotificationPreferences } from "@/lib/server/store";

export const runtime = "nodejs";

function normalizePermission(value: unknown): NotificationPermissionState | undefined {
  return value === "granted" || value === "denied" || value === "default" || value === "unsupported" ? value : undefined;
}

export async function GET() {
  const config = getPushConfigurationStatus();
  return NextResponse.json({
    ok: true,
    configured: config.configured,
    publicKey: config.publicKey,
    serviceWorkerPath: notificationServiceWorkerPath,
  });
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const permission = normalizePermission(body?.preferences?.lastPermission ?? body?.permission);
  const enabled = body?.preferences?.enabled === true || Boolean(body?.subscription);

  if (body?.subscription !== undefined && !isWebPushSubscriptionData(body.subscription)) {
    return NextResponse.json({ error: "Push subscription payload is invalid." }, { status: 400 });
  }

  if (!body?.subscription && !permission && body?.preferences?.enabled === undefined) {
    return NextResponse.json({ error: "A subscription or notification preferences payload is required." }, { status: 400 });
  }

  let subscriptionId = "";
  if (body?.subscription) {
    const saved = await savePushSubscription({
      subscription: body.subscription,
      userAgent: typeof body.userAgent === "string" ? body.userAgent : request.headers.get("user-agent") || "",
      deviceLabel: typeof body.deviceLabel === "string" ? body.deviceLabel : "",
    });
    subscriptionId = saved.id;
  }

  const preferences = await saveNotificationPreferences({
    enabled,
    lastPermission: permission,
  });

  return NextResponse.json({
    ok: true,
    id: subscriptionId,
    preferences,
  });
}
