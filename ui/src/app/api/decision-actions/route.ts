import { NextRequest, NextResponse } from "next/server";

import { applyDecisionActions, DecisionActionError } from "@/lib/server/decision-actions";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const result = await applyDecisionActions({
      source: body?.source,
      summary: typeof body?.summary === "string" ? body.summary : "",
      recommendations: Array.isArray(body?.recommendations) ? body.recommendations : [],
      mode: body?.mode,
      recommendationId: typeof body?.recommendationId === "string" ? body.recommendationId : undefined,
      allowCalendarWrites: Boolean(body?.allowCalendarWrites),
      preferCalendarDraft: Boolean(body?.preferCalendarDraft),
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof DecisionActionError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    console.error("[decision-actions] Could not apply decision actions.", error);
    return NextResponse.json(
      {
        error: "Could not turn this recommendation into follow-up actions right now.",
      },
      { status: 500 },
    );
  }
}
