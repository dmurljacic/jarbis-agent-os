import { NextRequest, NextResponse } from "next/server";
import type { NotificationPermissionState } from "@/lib/types";
import { removePushSubscription } from "@/lib/server/push";
import { saveNotificationPreferences } from "@/lib/server/store";

export const runtime = "nodejs";

function normalizePermission(value: unknown): NotificationPermissionState | undefined {
  return value === "granted" || value === "denied" || value === "default" || value === "unsupported" ? value : undefined;
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const endpoint = typeof body?.endpoint === "string" ? body.endpoint.trim() : "";
  const permission = normalizePermission(body?.preferences?.lastPermission ?? body?.permission);

  let removed = 0;
  if (endpoint) {
    const result = await removePushSubscription(endpoint);
    removed = result.removed;
  }

  const preferences = await saveNotificationPreferences({
    enabled: false,
    lastPermission: permission,
  });

  return NextResponse.json({
    ok: true,
    removed,
    preferences,
  });
}
