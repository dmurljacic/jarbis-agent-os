import { NextRequest, NextResponse } from "next/server";
import { createRecipe, listRecipes } from "@/lib/server/store";
import { validateRecipeInput } from "@/lib/server/validators";

export async function GET() {
  return NextResponse.json(await listRecipes());
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const result = validateRecipeInput(body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const recipe = await createRecipe(result.value);
  return NextResponse.json(recipe);
}
