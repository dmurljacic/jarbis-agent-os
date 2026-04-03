import { RecipesPageClient } from "@/components/recipes/recipes-page-client";
import { listRecipes } from "@/lib/server/store";

export default async function RecipesPage() {
  const recipes = await listRecipes();
  return <RecipesPageClient initialRecipes={recipes} />;
}
export const dynamic = "force-dynamic";
