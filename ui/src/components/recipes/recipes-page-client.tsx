"use client";

import Link from "next/link";
import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/app/empty-state";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { PageHeader } from "@/components/app/page-header";
import { apiFetch } from "@/lib/api";
import type { Recipe } from "@/lib/types";

export function RecipesPageClient({ initialRecipes }: { initialRecipes: Recipe[] }) {
  const [recipes, setRecipes] = useState(initialRecipes);
  const [query, setQuery] = useState("");
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error" | "neutral">("neutral");
  const [saving, setSaving] = useState(false);

  const filteredRecipes = recipes.filter((recipe) => {
    const haystack = `${recipe.name} ${recipe.description} ${recipe.tags.join(" ")} ${recipe.ingredients.join(" ")}`.toLowerCase();
    return haystack.includes(query.toLowerCase());
  });

  async function deleteRecipe(id: string) {
    const confirmed = window.confirm("Delete this recipe?");
    if (!confirmed) {
      return;
    }

    try {
      setSaving(true);
      await apiFetch<{ success: true }>(`/api/recipes/${id}`, { method: "DELETE" });
      setRecipes((current) => current.filter((item) => item.id !== id));
      setMessage("Recipe deleted.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to delete recipe.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Recipes"
        title="Recipe library"
        description="Manage imported recipes and hand-edited recipes in one consistent library. This is the foundation for meal plans, grocery workflows, and future pantry logic."
        actions={
          <Link href="/recipes/new">
            <Button>New recipe</Button>
          </Link>
        }
      />

      <Card className="rounded-3xl border-border bg-card/90">
        <CardHeader>
          <CardTitle className="text-xl">Search recipes</CardTitle>
          <CardDescription>Filter by title, tags, description, or ingredient text.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name, tag, or ingredient" />
          {message ? <FeedbackMessage tone={messageTone} message={message} /> : null}
        </CardContent>
      </Card>

      {filteredRecipes.length > 0 ? (
        <section className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {filteredRecipes.map((recipe) => (
            <Card key={recipe.id} className="rounded-3xl border-border bg-card/90">
              <CardHeader>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <CardTitle className="text-xl">{recipe.name}</CardTitle>
                    <CardDescription>{recipe.source}{recipe.tags.length ? ` • ${recipe.tags.join(", ")}` : ""}</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  {recipe.description || "No summary yet. Open the recipe to add notes, clean up OCR text, or organize tags."}
                </p>
                <div className="grid grid-cols-2 gap-3 text-sm text-muted-foreground">
                  <div className="rounded-2xl bg-background px-3 py-3">
                    <div className="font-medium text-foreground">{recipe.ingredients.length}</div>
                    Ingredients
                  </div>
                  <div className="rounded-2xl bg-background px-3 py-3">
                    <div className="font-medium text-foreground">{recipe.steps.length}</div>
                    Steps
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link href={`/recipes/${recipe.id}`} className="flex-1">
                    <Button className="w-full">Open recipe</Button>
                  </Link>
                  <Button variant="destructive" onClick={() => void deleteRecipe(recipe.id)} disabled={saving}>
                    {saving ? "Deleting..." : "Delete"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </section>
      ) : (
        <EmptyState
          title={recipes.length === 0 ? "No recipes yet" : "No recipes match this search"}
          detail={recipes.length === 0 ? "Create a recipe or review an imported one to start your library." : "Try a different search or clear the filter."}
        />
      )}
    </div>
  );
}
