import { NextRequest, NextResponse } from "next/server";
import { getCFOData, saveCFOData } from "@/lib/server/cfo";
import { validateCFODataInput } from "@/lib/server/validators";

export async function GET() {
  return NextResponse.json(await getCFOData());
}

export async function PUT(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "CFO payload must be valid JSON." }, { status: 400 });
  }

  const result = validateCFODataInput(body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json(await saveCFOData(result.value));
}
