import { NextRequest, NextResponse } from "next/server";
import { createStreamingTitle, getStreamingDashboard, saveStreamingData } from "@/lib/server/streaming";
import { validateStreamingDataInput, validateStreamingTitleInput } from "@/lib/server/validators";

export async function GET() {
  return NextResponse.json(await getStreamingDashboard());
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const result = validateStreamingTitleInput(body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const title = await createStreamingTitle(result.value);
  return NextResponse.json(title);
}

export async function PUT(request: NextRequest) {
  const body = await request.json();
  const result = validateStreamingDataInput(body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const data = await saveStreamingData(result.value);
  return NextResponse.json(data);
}
