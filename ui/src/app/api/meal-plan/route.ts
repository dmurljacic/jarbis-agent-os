import { NextRequest, NextResponse } from "next/server";
import { getMealPlan, saveMealPlan } from "@/lib/server/store";
import { validateMealPlanInput } from "@/lib/server/validators";

export async function GET() {
  return NextResponse.json(await getMealPlan());
}

export async function PUT(request: NextRequest) {
  const body = await request.json();
  const result = validateMealPlanInput(body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const plan = await saveMealPlan(result.value);
  return NextResponse.json(plan);
}
