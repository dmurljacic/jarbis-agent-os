import { NextRequest, NextResponse } from "next/server";
import { executeStoredPlanForRequest, ExecutionAgentServiceError } from "@/lib/server/execution-agent";
import type { ExecutionAgentRequestInput } from "@/lib/types";

async function parseExecutionInput(request: NextRequest): Promise<ExecutionAgentRequestInput | undefined> {
  const contentLength = request.headers.get("content-length");
  if (!contentLength || contentLength === "0") {
    return undefined;
  }

  try {
    return (await request.json()) as ExecutionAgentRequestInput;
  } catch {
    throw new ExecutionAgentServiceError("Execution request body must be valid JSON.", 400);
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  try {
    const input = await parseExecutionInput(request);
    return NextResponse.json(await executeStoredPlanForRequest(id, { input }));
  } catch (error) {
    if (error instanceof ExecutionAgentServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    const message = error instanceof Error ? error.message : "Could not execute the stored Builder plan.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export const runtime = "nodejs";
