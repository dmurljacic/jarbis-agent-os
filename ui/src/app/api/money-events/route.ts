import { NextRequest, NextResponse } from "next/server";
import { createMoneyEvent, listMoneyEvents } from "@/lib/server/store";
import { validateMoneyEventInput } from "@/lib/server/validators";

export async function GET() {
  return NextResponse.json(await listMoneyEvents());
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const result = validateMoneyEventInput(body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const event = await createMoneyEvent(result.value);
  return NextResponse.json(event);
}
