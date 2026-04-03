"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { PageHeader } from "@/components/app/page-header";
import { apiFetch, jsonRequest } from "@/lib/api";
import type { Recipe } from "@/lib/types";

function recipeToDraft(recipe?: Recipe | null) {
  return {
    name: recipe?.name || "",
    description: recipe?.description || "",
    ingredients: recipe?.ingredients.join("\n") || "",
    steps: recipe?.steps.join("\n") || "",
    tags: recipe?.tags.join(", ") || "",
    source: recipe?.source || "manual",
    sourceUrl: recipe?.sourceUrl || "",
    sourceFile: recipe?.sourceFile || "",
  };
}

export function RecipeEditorClient({ recipe }: { recipe: Recipe | null }) {
  const router = useRouter();
  const [draft, setDraft] = useState(recipeToDraft(recipe));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error" | "neutral">("neutral");

  async function saveRecipe() {
    if (!draft.name.trim()) {
      setMessage("Recipe name is required.");
      setMessageTone("error");
      return;
    }

    setSaving(true);
    setMessage("");

    const payload = {
      name: draft.name,
      description: draft.description,
      ingredients: draft.ingredients.split("\n").map((item) => item.trim()).filter(Boolean),
      steps: draft.steps.split("\n").map((item) => item.trim()).filter(Boolean),
      tags: draft.tags.split(",").map((item) => item.trim()).filter(Boolean),
      source: draft.source,
      sourceUrl: draft.sourceUrl,
      sourceFile: draft.sourceFile,
    };

    try {
      if (recipe) {
        const updated = await apiFetch<Recipe>(`/api/recipes/${recipe.id}`, jsonRequest(payload, { method: "PUT" }));
        setMessage("Recipe updated.");
        setMessageTone("success");
        router.replace(`/recipes/${updated.id}`);
      } else {
        const created = await apiFetch<Recipe>("/api/recipes", jsonRequest(payload, { method: "POST" }));
        router.push(`/recipes/${created.id}`);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save recipe.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  async function deleteRecipe() {
    if (!recipe) {
      return;
    }

    const confirmed = window.confirm("Delete this recipe?");
    if (!confirmed) {
      return;
    }

    setSaving(true);
    try {
      await apiFetch<{ success: true }>(`/api/recipes/${recipe.id}`, { method: "DELETE" });
      router.push("/recipes");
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
        eyebrow="Recipe editor"
        title={recipe ? recipe.name : "New recipe"}
        description="Keep recipe CRUD simple and reliable. This editor supports both imported recipes and hand-entered recipes."
        actions={
          <Link href="/recipes">
            <Button variant="outline">Back to recipes</Button>
          </Link>
        }
      />

      <Card className="rounded-3xl border-border bg-card/90">
        <CardHeader>
          <CardTitle className="text-xl">{recipe ? "Update recipe details" : "Create a recipe"}</CardTitle>
          <CardDescription>Use one item per line for ingredients and steps to keep downstream meal planning consistent.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-2 text-sm">
              <span className="font-medium">Recipe name</span>
              <Input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Weeknight turkey taco salad" />
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">Source</span>
              <Input value={draft.source} onChange={(event) => setDraft({ ...draft, source: event.target.value })} placeholder="manual, image, url" />
            </label>
          </div>

          <label className="space-y-2 text-sm">
            <span className="font-medium">Description</span>
            <Textarea value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="Short summary, serving note, or cleanup note." />
          </label>

          <div className="grid gap-4 md:grid-cols-2">
            <label className="space-y-2 text-sm">
              <span className="font-medium">Source URL</span>
              <Input value={draft.sourceUrl} onChange={(event) => setDraft({ ...draft, sourceUrl: event.target.value })} placeholder="https://..." />
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">Source file</span>
              <Input value={draft.sourceFile} onChange={(event) => setDraft({ ...draft, sourceFile: event.target.value })} placeholder="/path/to/image.jpg" />
            </label>
          </div>

          <label className="space-y-2 text-sm">
            <span className="font-medium">Tags</span>
            <Input value={draft.tags} onChange={(event) => setDraft({ ...draft, tags: event.target.value })} placeholder="thai, dinner, favorite" />
          </label>

          <div className="grid gap-4 xl:grid-cols-2">
            <label className="space-y-2 text-sm">
              <span className="font-medium">Ingredients</span>
              <Textarea value={draft.ingredients} onChange={(event) => setDraft({ ...draft, ingredients: event.target.value })} placeholder="One ingredient per line" className="min-h-72" />
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">Steps</span>
              <Textarea value={draft.steps} onChange={(event) => setDraft({ ...draft, steps: event.target.value })} placeholder="One step per line" className="min-h-72" />
            </label>
          </div>

          <div className="flex flex-wrap gap-3">
              <Button onClick={saveRecipe} disabled={saving}>
              {saving ? "Saving..." : recipe ? "Save recipe" : "Create recipe"}
            </Button>
            {recipe ? (
              <Button variant="destructive" onClick={() => void deleteRecipe()} disabled={saving}>
                Delete recipe
              </Button>
            ) : null}
          </div>

          {message ? <FeedbackMessage tone={messageTone} message={message} /> : null}
        </CardContent>
      </Card>
    </div>
  );
}
