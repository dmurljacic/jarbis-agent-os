import { NextRequest, NextResponse } from "next/server";
import { getSettings, saveSettings } from "@/lib/server/store";
import { validateSettingsInput } from "@/lib/server/validators";

export async function GET() {
  return NextResponse.json(await getSettings());
}

export async function PUT(request: NextRequest) {
  const body = await request.json();
  const result = validateSettingsInput(body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const settings = await saveSettings(result.value);
  return NextResponse.json(settings);
}
