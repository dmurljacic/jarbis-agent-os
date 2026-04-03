"use client";

import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/app/empty-state";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { PageHeader } from "@/components/app/page-header";
import { apiFetch, jsonRequest } from "@/lib/api";
import type { MealPlan, MealPrepSession, MealType, Recipe } from "@/lib/types";

function todayDate() {
  return new Date().toISOString().slice(0, 10);
}

function addDays(date: string, days: number) {
  const value = new Date(`${date}T12:00:00`);
  value.setDate(value.getDate() + days);
  return value.toISOString().slice(0, 10);
}

function formatDate(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

type MealDraft = {
  date: string;
  mealType: MealType;
  recipeId: string;
  title: string;
  notes: string;
  servings: string;
};

type PrepDraft = {
  date: string;
  title: string;
  startTime: string;
  endTime: string;
  notes: string;
};

export function MealPlanPageClient({
  initialPlan,
  recipes,
}: {
  initialPlan: MealPlan;
  recipes: Recipe[];
}) {
  const today = todayDate();
  const [plan, setPlan] = useState(initialPlan);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [messageTone, setMessageTone] = useState<"success" | "error" | "neutral">("neutral");
  const [rangeStart, setRangeStart] = useState(today);
  const [rangeEnd, setRangeEnd] = useState(addDays(today, 13));
  const [mealDraft, setMealDraft] = useState<MealDraft>({
    date: today,
    mealType: "dinner",
    recipeId: "",
    title: "",
    notes: "",
    servings: "4",
  });
  const [prepDraft, setPrepDraft] = useState<PrepDraft>({
    date: today,
    title: "Meal prep",
    startTime: "15:00",
    endTime: "17:00",
    notes: "",
  });

  const groupedDates = useMemo(() => {
    const dates = new Set<string>();
    plan.entries.forEach((entry) => {
      if (entry.date >= rangeStart && entry.date <= rangeEnd) {
        dates.add(entry.date);
      }
    });
    plan.prepSessions.forEach((session) => {
      if (session.date >= rangeStart && session.date <= rangeEnd) {
        dates.add(session.date);
      }
    });
    return Array.from(dates).sort();
  }, [plan.entries, plan.prepSessions, rangeStart, rangeEnd]);

  const nextFiveDinners = useMemo(() => (
    plan.entries
      .filter((entry) => entry.mealType === "dinner" && entry.date >= today)
      .sort((left, right) => left.date.localeCompare(right.date))
      .slice(0, 5)
  ), [plan.entries, today]);

  async function savePlan(nextPlan = plan, successMessage = "Meal plan saved.") {
    setSaving(true);
    setMessage("");

    try {
      const saved = await apiFetch<MealPlan>("/api/meal-plan", jsonRequest(nextPlan, { method: "PUT" }));
      setPlan(saved);
      setMessage(successMessage);
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save meal plan.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  function updatePrepSession(id: string, updater: (current: MealPrepSession) => MealPrepSession) {
    setPlan((current) => ({
      ...current,
      prepSessions: current.prepSessions.map((session) =>
        session.id === id ? { ...updater(session), updatedAt: new Date().toISOString() } : session,
      ),
    }));
  }

  function addMeal() {
    const recipe = recipes.find((item) => item.id === mealDraft.recipeId);
    setPlan((current) => ({
      ...current,
      entries: [
        ...current.entries,
        {
          id: `meal_${Date.now()}`,
          date: mealDraft.date,
          mealType: mealDraft.mealType,
          recipeId: recipe?.id || "",
          recipeName: recipe?.name || "",
          title: mealDraft.title || recipe?.name || `${mealDraft.mealType} plan`,
          notes: mealDraft.notes,
          servings: Number(mealDraft.servings) || 4,
          sourceType: "manual",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    }));

    setMealDraft({
      date: mealDraft.date,
      mealType: "dinner",
      recipeId: "",
      title: "",
      notes: "",
      servings: "4",
    });
    setMessage("Meal added locally. Save when you are ready.");
    setMessageTone("neutral");
  }

  function addPrepSession() {
    setPlan((current) => ({
      ...current,
      prepSessions: [
        ...current.prepSessions,
        {
          id: `prep_${Date.now()}`,
          date: prepDraft.date,
          title: prepDraft.title,
          startTime: prepDraft.startTime,
          endTime: prepDraft.endTime,
          linkedMealPlanEntryIds: current.entries.filter((entry) => entry.date === prepDraft.date).map((entry) => entry.id),
          notes: prepDraft.notes,
          sourceType: "manual",
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      ],
    }));

    setPrepDraft((current) => ({
      ...current,
      title: "Meal prep",
      notes: "",
    }));
    setMessage("Prep session added locally. Save when you are ready.");
    setMessageTone("neutral");
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Meal plan"
        title="Flexible meal planning"
        description="Plan meals and prep sessions on any dates you want. The old five-day dinner rhythm still works, but it now sits on top of a dated calendar-friendly model."
        actions={<Button onClick={() => void savePlan()} disabled={saving}>{saving ? "Saving..." : "Save meal plan"}</Button>}
      />

      {message ? <FeedbackMessage tone={messageTone} message={message} /> : null}

      <section className="grid gap-6 xl:grid-cols-3">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Add meal</CardTitle>
            <CardDescription>Assign meals to real dates instead of fixed slots.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input type="date" value={mealDraft.date} onChange={(event) => setMealDraft((current) => ({ ...current, date: event.target.value }))} />
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={mealDraft.mealType}
              onChange={(event) => setMealDraft((current) => ({ ...current, mealType: event.target.value as MealType }))}
            >
              <option value="breakfast">Breakfast</option>
              <option value="lunch">Lunch</option>
              <option value="dinner">Dinner</option>
              <option value="snack">Snack</option>
              <option value="other">Other</option>
            </select>
            <select
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={mealDraft.recipeId}
              onChange={(event) => {
                const recipe = recipes.find((item) => item.id === event.target.value);
                setMealDraft((current) => ({
                  ...current,
                  recipeId: event.target.value,
                  title: recipe?.name || current.title,
                }));
              }}
            >
              <option value="">No linked recipe</option>
              {recipes.map((recipe) => (
                <option key={recipe.id} value={recipe.id}>{recipe.name}</option>
              ))}
            </select>
            <Input value={mealDraft.title} onChange={(event) => setMealDraft((current) => ({ ...current, title: event.target.value }))} placeholder="Meal title" />
            <Input value={mealDraft.servings} onChange={(event) => setMealDraft((current) => ({ ...current, servings: event.target.value }))} placeholder="Servings" />
            <Textarea value={mealDraft.notes} onChange={(event) => setMealDraft((current) => ({ ...current, notes: event.target.value }))} placeholder="Notes" />
            <Button onClick={addMeal} disabled={!mealDraft.date}>Add meal</Button>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Add prep session</CardTitle>
            <CardDescription>Create prep blocks that can later show up in the Calendar module too.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input type="date" value={prepDraft.date} onChange={(event) => setPrepDraft((current) => ({ ...current, date: event.target.value }))} />
            <Input value={prepDraft.title} onChange={(event) => setPrepDraft((current) => ({ ...current, title: event.target.value }))} placeholder="Prep title" />
            <div className="grid gap-3 md:grid-cols-2">
              <Input type="time" value={prepDraft.startTime} onChange={(event) => setPrepDraft((current) => ({ ...current, startTime: event.target.value }))} />
              <Input type="time" value={prepDraft.endTime} onChange={(event) => setPrepDraft((current) => ({ ...current, endTime: event.target.value }))} />
            </div>
            <Textarea value={prepDraft.notes} onChange={(event) => setPrepDraft((current) => ({ ...current, notes: event.target.value }))} placeholder="Prep notes" />
            <Button onClick={addPrepSession} disabled={!prepDraft.date}>Add prep session</Button>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Next 5 dinners</CardTitle>
            <CardDescription>This keeps the simple weekly dinner rhythm available on top of the more flexible planner.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {nextFiveDinners.length > 0 ? nextFiveDinners.map((entry) => (
              <div key={entry.id} className="rounded-2xl border border-border bg-background px-4 py-3">
                <div className="text-sm font-medium">{formatDate(entry.date)}</div>
                <p className="mt-1 text-sm text-muted-foreground">{entry.title || entry.recipeName || "No dinner set"}</p>
              </div>
            )) : (
              <EmptyState title="No dinners planned" detail="Add dated dinner entries and they will show up here automatically." />
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.72fr_1.28fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Planning range</CardTitle>
            <CardDescription>Filter the editable plan below by date range.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="space-y-2 text-sm">
              <span className="font-medium">From</span>
              <Input type="date" value={rangeStart} onChange={(event) => setRangeStart(event.target.value)} />
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">To</span>
              <Input type="date" value={rangeEnd} onChange={(event) => setRangeEnd(event.target.value)} />
            </label>
            <p className="text-sm text-muted-foreground">
              Use the Calendar tab when you want a month, week, or day view with assistant-created events and meal-prep blocks shown together.
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Planned days</CardTitle>
            <CardDescription>Edit meals and prep sessions directly, then save once when you are happy with the plan.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {groupedDates.length === 0 ? (
              <EmptyState title="Nothing planned in this range" detail="Add a meal or prep session above, or widen the date range." />
            ) : groupedDates.map((date) => {
              const meals = plan.entries
                .filter((entry) => entry.date === date)
                .sort((left, right) => left.mealType.localeCompare(right.mealType));
              const prepSessions = plan.prepSessions.filter((session) => session.date === date);

              return (
                <div key={date} className="rounded-3xl border border-border bg-background p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-lg font-semibold">{formatDate(date)}</div>
                      <div className="text-sm text-muted-foreground">{meals.length} meals · {prepSessions.length} prep sessions</div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-4">
                    {meals.map((entry) => (
                      <div key={entry.id} className="rounded-2xl border border-border px-4 py-4">
                        <div className="grid gap-3 lg:grid-cols-[0.18fr_0.28fr_0.22fr_0.12fr_0.2fr]">
                          <select
                            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                            value={entry.mealType}
                            onChange={(event) =>
                              setPlan((current) => ({
                                ...current,
                                entries: current.entries.map((item) =>
                                  item.id === entry.id ? { ...item, mealType: event.target.value as MealType, updatedAt: new Date().toISOString() } : item,
                                ),
                              }))
                            }
                          >
                            <option value="breakfast">Breakfast</option>
                            <option value="lunch">Lunch</option>
                            <option value="dinner">Dinner</option>
                            <option value="snack">Snack</option>
                            <option value="other">Other</option>
                          </select>

                          <select
                            className="h-10 rounded-md border border-input bg-background px-3 text-sm"
                            value={entry.recipeId}
                            onChange={(event) => {
                              const recipe = recipes.find((item) => item.id === event.target.value);
                              setPlan((current) => ({
                                ...current,
                                entries: current.entries.map((item) =>
                                  item.id === entry.id
                                    ? {
                                        ...item,
                                        recipeId: recipe?.id || "",
                                        recipeName: recipe?.name || "",
                                        title: recipe?.name || item.title,
                                        updatedAt: new Date().toISOString(),
                                      }
                                    : item,
                                ),
                              }));
                            }}
                          >
                            <option value="">No linked recipe</option>
                            {recipes.map((recipe) => (
                              <option key={recipe.id} value={recipe.id}>{recipe.name}</option>
                            ))}
                          </select>

                          <Input
                            value={entry.title}
                            onChange={(event) =>
                              setPlan((current) => ({
                                ...current,
                                entries: current.entries.map((item) =>
                                  item.id === entry.id ? { ...item, title: event.target.value, updatedAt: new Date().toISOString() } : item,
                                ),
                              }))
                            }
                            placeholder="Meal title"
                          />

                          <Input
                            value={String(entry.servings)}
                            onChange={(event) =>
                              setPlan((current) => ({
                                ...current,
                                entries: current.entries.map((item) =>
                                  item.id === entry.id ? { ...item, servings: Number(event.target.value) || 0, updatedAt: new Date().toISOString() } : item,
                                ),
                              }))
                            }
                            placeholder="Servings"
                          />

                          <Button
                            variant="outline"
                            onClick={() =>
                              setPlan((current) => ({
                                ...current,
                                entries: current.entries.filter((item) => item.id !== entry.id),
                              }))
                            }
                          >
                            Remove meal
                          </Button>
                        </div>

                        <div className="mt-3">
                          <Textarea
                            value={entry.notes}
                            onChange={(event) =>
                              setPlan((current) => ({
                                ...current,
                                entries: current.entries.map((item) =>
                                  item.id === entry.id ? { ...item, notes: event.target.value, updatedAt: new Date().toISOString() } : item,
                                ),
                              }))
                            }
                            placeholder="Prep notes, leftovers, or serving reminders"
                          />
                        </div>
                      </div>
                    ))}

                    {prepSessions.map((session) => (
                      <div key={session.id} className="rounded-2xl border border-border bg-muted/40 px-4 py-4">
                        <div className="grid gap-3 lg:grid-cols-[0.34fr_0.18fr_0.18fr_0.3fr]">
                          <Input
                            value={session.title}
                            onChange={(event) => updatePrepSession(session.id, (current) => ({ ...current, title: event.target.value }))}
                            placeholder="Prep session title"
                          />
                          <Input
                            type="time"
                            value={session.startTime}
                            onChange={(event) => updatePrepSession(session.id, (current) => ({ ...current, startTime: event.target.value }))}
                          />
                          <Input
                            type="time"
                            value={session.endTime}
                            onChange={(event) => updatePrepSession(session.id, (current) => ({ ...current, endTime: event.target.value }))}
                          />
                          <Button
                            variant="outline"
                            onClick={() =>
                              setPlan((current) => ({
                                ...current,
                                prepSessions: current.prepSessions.filter((item) => item.id !== session.id),
                              }))
                            }
                          >
                            Remove prep
                          </Button>
                        </div>

                        <div className="mt-3">
                          <Textarea
                            value={session.notes}
                            onChange={(event) => updatePrepSession(session.id, (current) => ({ ...current, notes: event.target.value }))}
                            placeholder="What are you prepping, batching, or portioning?"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
