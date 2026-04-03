import { NextRequest, NextResponse } from "next/server";
import { runOscarRetirementGuide } from "@/lib/server/agent-intelligence";
import { MonteCarloEngineError } from "@/lib/server/monte-carlo-engine";
import type { RetirementGuideRequest } from "@/lib/simulation";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as RetirementGuideRequest;

  try {
    return NextResponse.json(await runOscarRetirementGuide(body));
  } catch (error) {
    if (error instanceof MonteCarloEngineError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Could not evaluate the retirement guide.",
      },
      { status: 503 },
    );
  }
}
