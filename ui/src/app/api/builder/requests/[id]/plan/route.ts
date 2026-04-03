import { NextRequest, NextResponse } from "next/server";
import { BuilderRequestServiceError, generateStoredPlanForRequest, getStoredPlanForRequest } from "@/lib/server/builder-requests";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  try {
    return NextResponse.json(await getStoredPlanForRequest(id));
  } catch (error) {
    if (error instanceof BuilderRequestServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    const message = error instanceof Error ? error.message : "Could not fetch build plan.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  try {
    return NextResponse.json(await generateStoredPlanForRequest(id));
  } catch (error) {
    if (error instanceof BuilderRequestServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    const message = error instanceof Error ? error.message : "Could not generate build plan.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
