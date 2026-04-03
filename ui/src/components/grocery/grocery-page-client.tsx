"use client";

import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/app/empty-state";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { PageHeader } from "@/components/app/page-header";
import { apiFetch, jsonRequest } from "@/lib/api";
import type { GroceryCategory, GroceryItem, Recipe } from "@/lib/types";

const categories: GroceryCategory[] = ["Produce", "Protein", "Dairy", "Frozen", "Pantry", "Bakery", "Household", "Other"];

function createDraft(item?: GroceryItem) {
  return {
    id: item?.id,
    name: item?.name || "",
    category: item?.category || "Produce",
    quantity: item?.quantity || "",
    source: item?.source || "manual",
    notes: item?.notes || "",
    recipeIds: item?.recipeIds || [],
  };
}

export function GroceryPageClient({
  initialItems,
  recipes,
}: {
  initialItems: GroceryItem[];
  recipes: Recipe[];
}) {
  const [items, setItems] = useState(initialItems);
  const [draft, setDraft] = useState(createDraft());
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error" | "neutral">("neutral");
  const [saving, setSaving] = useState(false);

  const grouped = categories.map((category) => ({
    category,
    items: items.filter((item) => item.category === category),
  }));

  async function saveItem() {
    if (!draft.name.trim()) {
      setMessage("Item name is required.");
      setMessageTone("error");
      return;
    }

    const payload = {
      name: draft.name,
      category: draft.category,
      quantity: draft.quantity,
      source: draft.source,
      notes: draft.notes,
      recipeIds: draft.recipeIds,
    };

    try {
      setSaving(true);
      if (draft.id) {
        const updated = await apiFetch<GroceryItem>(`/api/grocery/${draft.id}`, jsonRequest(payload, { method: "PUT" }));
        setItems((current) => current.map((item) => (item.id === updated.id ? updated : item)));
      } else {
        const created = await apiFetch<GroceryItem>("/api/grocery", jsonRequest(payload, { method: "POST" }));
        setItems((current) => [created, ...current]);
      }

      setDraft(createDraft());
      setMessage("Grocery item saved.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save grocery item.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  async function toggleItem(item: GroceryItem) {
    try {
      const updated = await apiFetch<GroceryItem>(`/api/grocery/${item.id}`, jsonRequest({ checked: !item.checked, name: item.name }, { method: "PUT" }));
      setItems((current) => current.map((entry) => (entry.id === updated.id ? updated : entry)));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to update grocery item.");
      setMessageTone("error");
    }
  }

  async function deleteItem(id: string) {
    try {
      setSaving(true);
      await apiFetch<{ success: true }>(`/api/grocery/${id}`, { method: "DELETE" });
      setItems((current) => current.filter((item) => item.id !== id));
      if (draft.id === id) {
        setDraft(createDraft());
      }
      setMessage("Grocery item deleted.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to delete grocery item.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Grocery"
        title="Grouped grocery list"
        description="Keep grocery items tied to categories and recipes now so future pantry logic and Costco optimization have a clean base."
      />

      <section className="grid gap-6 xl:grid-cols-[0.85fr_1.15fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">{draft.id ? "Edit grocery item" : "Add grocery item"}</CardTitle>
            <CardDescription>Use recipe links where you have them. The data contract is ready for future list generation.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Item name</span>
                <Input value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Limes" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Quantity</span>
                <Input value={draft.quantity} onChange={(event) => setDraft({ ...draft, quantity: event.target.value })} placeholder="4" />
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Category</span>
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={draft.category}
                  onChange={(event) => setDraft({ ...draft, category: event.target.value as GroceryCategory })}
                >
                  {categories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Source</span>
                <Input value={draft.source} onChange={(event) => setDraft({ ...draft, source: event.target.value })} placeholder="manual, recipe, meal-plan" />
              </label>
            </div>

            <label className="space-y-2 text-sm">
              <span className="font-medium">Recipe links</span>
              <select
                multiple
                value={draft.recipeIds}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    recipeIds: Array.from(event.target.selectedOptions).map((option) => option.value),
                  })
                }
                className="min-h-32 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                {recipes.map((recipe) => (
                  <option key={recipe.id} value={recipe.id}>
                    {recipe.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-2 text-sm">
              <span className="font-medium">Notes</span>
              <Input value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} placeholder="Costco, backup brand, pantry check" />
            </label>

            <div className="flex flex-wrap gap-3">
              <Button onClick={saveItem} disabled={saving}>{saving ? "Saving..." : "Save item"}</Button>
              <Button variant="outline" onClick={() => setDraft(createDraft())} disabled={saving}>
                Clear
              </Button>
            </div>

            {message ? <FeedbackMessage tone={messageTone} message={message} /> : null}
          </CardContent>
        </Card>

        <div className="space-y-4">
          {grouped.some((group) => group.items.length > 0) ? (
            grouped.map((group) =>
              group.items.length > 0 ? (
                <Card key={group.category} className="rounded-3xl border-border bg-card/90">
                  <CardHeader>
                    <CardTitle className="text-xl">{group.category}</CardTitle>
                    <CardDescription>{group.items.length} item{group.items.length === 1 ? "" : "s"}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {group.items.map((item) => (
                      <div key={item.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-background p-4 lg:flex-row lg:items-center lg:justify-between">
                        <div>
                          <div className="flex items-center gap-3">
                            <input type="checkbox" checked={item.checked} onChange={() => void toggleItem(item)} />
                            <span className={`font-medium ${item.checked ? "line-through text-muted-foreground" : ""}`}>{item.name}</span>
                          </div>
                          <p className="mt-2 text-sm text-muted-foreground">
                            {item.quantity || "No quantity"} • {item.source}
                            {item.recipeIds.length > 0 ? ` • ${item.recipeIds.length} linked recipe${item.recipeIds.length === 1 ? "" : "s"}` : ""}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Button variant="outline" onClick={() => setDraft(createDraft(item))}>
                            Edit
                          </Button>
                          <Button variant="destructive" onClick={() => void deleteItem(item.id)} disabled={saving}>
                            {saving ? "Deleting..." : "Delete"}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ) : null,
            )
          ) : (
            <EmptyState title="No grocery items yet" detail="Add items on the left to start building a grouped shopping list." />
          )}
        </div>
      </section>
    </div>
  );
}
