import { NextRequest, NextResponse } from "next/server";
import { runBobProjectCostAnalysis } from "@/lib/server/agent-intelligence";
import { MonteCarloEngineError, type ProjectCostEvaluationInput } from "@/lib/server/monte-carlo-engine";

export async function POST(request: NextRequest) {
  const body = (await request.json()) as ProjectCostEvaluationInput;

  try {
    return NextResponse.json(await runBobProjectCostAnalysis(body));
  } catch (error) {
    if (error instanceof MonteCarloEngineError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Could not evaluate the project-cost request.",
      },
      { status: 503 },
    );
  }
}
