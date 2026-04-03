import { NextRequest, NextResponse } from "next/server";
import { sendSettingsTestPushNotification } from "@/lib/server/push";
import { saveNotificationPreferences } from "@/lib/server/store";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const body = await request.json();
  const endpoint = typeof body?.endpoint === "string" ? body.endpoint.trim() : "";
  const path = typeof body?.path === "string" ? body.path : "/settings?panel=notifications";

  if (!endpoint) {
    return NextResponse.json({ error: "A saved subscription endpoint is required." }, { status: 400 });
  }

  try {
    const result = await sendSettingsTestPushNotification({ endpoint, path });
    return NextResponse.json(result);
  } catch (error) {
    await saveNotificationPreferences({ lastTestedAt: new Date().toISOString() });
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not send the test push notification." },
      { status: 500 },
    );
  }
}
