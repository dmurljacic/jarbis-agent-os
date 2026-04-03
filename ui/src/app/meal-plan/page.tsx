import { MealPlanPageClient } from "@/components/meal-plan/meal-plan-page-client";
import { getMealPlan, listRecipes } from "@/lib/server/store";

export default async function MealPlanPage() {
  const [plan, recipes] = await Promise.all([getMealPlan(), listRecipes()]);
  return <MealPlanPageClient initialPlan={plan} recipes={recipes} />;
}
export const dynamic = "force-dynamic";
