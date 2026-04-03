import { NextRequest, NextResponse } from "next/server";
import { evaluatePlan, MonteCarloEngineError } from "@/lib/server/monte-carlo-engine";
import type { SimulationInputs } from "@/lib/simulation";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as SimulationInputs;

  try {
    return NextResponse.json(await evaluatePlan(body));
  } catch (error) {
    if (error instanceof MonteCarloEngineError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Could not evaluate the planning request.",
      },
      { status: 503 },
    );
  }
}
