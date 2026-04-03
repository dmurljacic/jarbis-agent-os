import { NextRequest, NextResponse } from "next/server";
import { EmailPipelineError, listEmailProcessingRecords, processInboundEmail } from "@/lib/server/email-pipeline";

export async function GET() {
  try {
    return NextResponse.json(await listEmailProcessingRecords());
  } catch (error) {
    if (error instanceof EmailPipelineError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    const message = error instanceof Error ? error.message : "Could not list email processing records.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Inbound email request body must be valid JSON." }, { status: 400 });
  }

  try {
    return NextResponse.json(await processInboundEmail(body));
  } catch (error) {
    if (error instanceof EmailPipelineError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    const message = error instanceof Error ? error.message : "Could not process inbound email.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export const runtime = "nodejs";
