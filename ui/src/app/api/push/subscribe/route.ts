import { NextRequest, NextResponse } from "next/server";
import { isWebPushSubscriptionData } from "@/lib/push";
import { getPushConfigurationStatus, removePushSubscription, savePushSubscription } from "@/lib/server/push";
import { saveNotificationPreferences } from "@/lib/server/store";

export const runtime = "nodejs";

export async function GET() {
  const config = getPushConfigurationStatus();
  return NextResponse.json({
    ok: true,
    configured: config.configured,
    publicKey: config.publicKey,
  });
}

export async function POST(request: NextRequest) {
  const body = await request.json();

  if (!isWebPushSubscriptionData(body.subscription)) {
    return NextResponse.json({ error: "Push subscription payload is invalid." }, { status: 400 });
  }

  const saved = await savePushSubscription({
    subscription: body.subscription,
    userAgent: typeof body.userAgent === "string" ? body.userAgent : request.headers.get("user-agent") || "",
    deviceLabel: typeof body.deviceLabel === "string" ? body.deviceLabel : "",
  });
  await saveNotificationPreferences({
    enabled: true,
    lastPermission: body.permission === "denied" || body.permission === "default" || body.permission === "unsupported" ? body.permission : "granted",
  });

  return NextResponse.json({ ok: true, id: saved.id });
}

export async function DELETE(request: NextRequest) {
  const body = await request.json();
  if (!body || typeof body.endpoint !== "string" || !body.endpoint.trim()) {
    return NextResponse.json({ error: "Subscription endpoint is required." }, { status: 400 });
  }

  const result = await removePushSubscription(body.endpoint);
  await saveNotificationPreferences({
    enabled: false,
    lastPermission: body.permission === "granted" || body.permission === "denied" || body.permission === "default" || body.permission === "unsupported"
      ? body.permission
      : undefined,
  });
  return NextResponse.json({ ok: true, removed: result.removed });
}
