import { NextRequest, NextResponse } from "next/server";
import { generateBuilderPlan } from "@/lib/server/builder";
import { validateBuilderRequestInput } from "@/lib/server/validators";

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Builder request payload must be valid JSON." }, { status: 400 });
  }

  const result = validateBuilderRequestInput(body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const plan = await generateBuilderPlan(result.value);
  return NextResponse.json(plan);
}
