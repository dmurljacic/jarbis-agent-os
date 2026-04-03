import { NextResponse } from "next/server";
import { generateDashboardBrief } from "@/lib/server/dashboard-brief";
import { getMealPlan, listPendingRecipeApprovals, listRecipes } from "@/lib/server/store";

export async function GET() {
  const [recipes, mealPlan, pendingApprovals] = await Promise.all([
    listRecipes(),
    getMealPlan(),
    listPendingRecipeApprovals(),
  ]);

  const recipeNames = recipes.map((recipe) => recipe.name || "Untitled recipe").slice(0, 12);
  const nextDinners = mealPlan.entries
    .filter((entry) => entry.recipeName)
    .slice(0, 5)
    .map((entry) => ({
      date: entry.date,
      recipeName: entry.recipeName,
    }));

  return NextResponse.json(await generateDashboardBrief({
    recipeCount: recipes.length,
    pendingApprovals: pendingApprovals.length,
    dinners: nextDinners,
    recipeNames,
  }));
}
