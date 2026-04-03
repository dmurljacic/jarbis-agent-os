import { NextRequest, NextResponse } from "next/server";
import { saveSettings, testIntegrationConnection } from "@/lib/server/store";
import type { SettingsData } from "@/lib/types";
import { validateSettingsInput } from "@/lib/server/validators";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as { key?: string; settings?: SettingsData };

  if (body.settings) {
    const result = validateSettingsInput(body.settings);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 400 });
    }
    await saveSettings(result.value);
  }

  if (!body.key) {
    return NextResponse.json({ error: "Missing integration key" }, { status: 400 });
  }

  return NextResponse.json(await testIntegrationConnection(body.key));
}
