import { NextRequest, NextResponse } from "next/server";
import { runOscarHomeAffordabilityAnalysis } from "@/lib/server/agent-intelligence";
import { MonteCarloEngineError } from "@/lib/server/monte-carlo-engine";
import type { HomeAffordabilityRequest } from "@/lib/simulation";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as HomeAffordabilityRequest;

  try {
    return NextResponse.json(await runOscarHomeAffordabilityAnalysis(body));
  } catch (error) {
    if (error instanceof MonteCarloEngineError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Could not evaluate home affordability.",
      },
      { status: 503 },
    );
  }
}
