import { notFound } from "next/navigation";
import { RecipeEditorClient } from "@/components/recipes/recipe-editor-client";
import { getRecipe } from "@/lib/server/store";

export default async function RecipeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const recipe = await getRecipe(id);

  if (!recipe) {
    notFound();
  }

  return <RecipeEditorClient recipe={recipe} />;
}
