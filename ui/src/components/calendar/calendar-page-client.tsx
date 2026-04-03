"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PageHeader } from "@/components/app/page-header";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { StatusBadge } from "@/components/app/status-badge";
import { EmptyState } from "@/components/app/empty-state";
import { apiFetch, jsonRequest } from "@/lib/api";
import type {
  CalendarDisplayItem,
  CalendarFilterPreset,
  CalendarFilterSource,
  CalendarFilterState,
  CalendarModuleSource,
  CalendarRecurringRule,
  CalendarViewData,
  MealPlan,
  MealType,
  Recipe,
} from "@/lib/types";

type ViewMode = "month" | "week" | "day";
const SOURCE_FILTERS: Array<{ value: CalendarFilterSource; label: string }> = [
  { value: "personal", label: "Personal" },
  { value: "meal_plan", label: "Meal plan" },
  { value: "money", label: "Money" },
  { value: "task", label: "Tasks" },
  { value: "assistant", label: "Assistant" },
  { value: "calendar", label: "Other events" },
];
const EVENT_SOURCE_OPTIONS: Array<{ value: CalendarModuleSource; label: string }> = [
  { value: "task", label: "Task or reminder" },
  { value: "meal_plan", label: "Meal plan item" },
  { value: "meal_prep", label: "Meal prep block" },
  { value: "assistant", label: "Assistant-created event" },
  { value: "calendar", label: "General calendar event" },
];
const RECURRENCE_OPTIONS: Array<{ value: CalendarRecurringRule["frequency"] | ""; label: string }> = [
  { value: "", label: "Does not repeat yet" },
  { value: "daily", label: "Daily" },
  { value: "weekly", label: "Weekly" },
  { value: "monthly", label: "Monthly" },
  { value: "yearly", label: "Yearly" },
];

function startOfWeek(date: string) {
  const value = new Date(`${date}T12:00:00`);
  const day = value.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  value.setDate(value.getDate() + diff);
  return value.toISOString().slice(0, 10);
}

function addDays(date: string, days: number) {
  const value = new Date(`${date}T12:00:00`);
  value.setDate(value.getDate() + days);
  return value.toISOString().slice(0, 10);
}

function addMonths(date: string, months: number) {
  const value = new Date(`${date}T12:00:00`);
  value.setMonth(value.getMonth() + months);
  return value.toISOString().slice(0, 10);
}

function shiftAnchorDate(view: ViewMode, anchorDate: string, direction: -1 | 1) {
  if (view === "month") {
    return addMonths(anchorDate, direction);
  }

  if (view === "week") {
    return addDays(anchorDate, direction * 7);
  }

  return addDays(anchorDate, direction);
}

function monthGrid(anchorDate: string) {
  const anchor = new Date(`${anchorDate}T12:00:00`);
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const firstIso = first.toISOString().slice(0, 10);
  const gridStart = startOfWeek(firstIso);
  return Array.from({ length: 42 }).map((_, index) => addDays(gridStart, index));
}

function formatDateLabel(date: string) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function formatTime(value: string) {
  if (!value.includes("T")) {
    return "All day";
  }

  return new Date(value).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });
}

function formatRangeLabel(view: ViewMode, anchorDate: string, from: string, to: string) {
  if (view === "month") {
    return new Date(`${anchorDate}T12:00:00`).toLocaleDateString(undefined, {
      month: "long",
      year: "numeric",
    });
  }

  if (view === "day") {
    return formatDateLabel(anchorDate);
  }

  return `${formatDateLabel(from)} to ${formatDateLabel(to)}`;
}

function rangeFor(view: ViewMode, anchorDate: string) {
  if (view === "day") {
    return { from: anchorDate, to: anchorDate };
  }

  if (view === "week") {
    const from = startOfWeek(anchorDate);
    return { from, to: addDays(from, 6) };
  }

  const days = monthGrid(anchorDate);
  return { from: days[0], to: days[days.length - 1] };
}

function buildCalendarUrl(from: string, to: string, visibleCalendarIds: string[], visibleSources: CalendarFilterSource[]) {
  const params = new URLSearchParams({
    from,
    to,
    visibleCalendarIds: visibleCalendarIds.join(","),
    visibleSources: visibleSources.join(","),
  });
  return `/api/calendar?${params.toString()}`;
}

function calendarLabel(data: CalendarViewData, calendarId: string) {
  return data.connectedCalendars.find((calendar) => calendar.id === calendarId)?.name
    || data.calendars.find((calendar) => calendar.id === calendarId)?.label
    || "Calendar";
}

function accessLabel(isReadOnly: boolean, isWritable: boolean) {
  if (isWritable && !isReadOnly) {
    return "Writable";
  }

  return "Read-only";
}

function sourceLabel(source: CalendarFilterSource) {
  return SOURCE_FILTERS.find((item) => item.value === source)?.label || source;
}

function sourceCategoryForItem(item: { sourceModule: CalendarModuleSource; calendarId?: string }) {
  if (item.sourceModule === "assistant") {
    return "assistant" as const;
  }

  if (item.sourceModule === "meal_plan" || item.sourceModule === "meal_prep") {
    return "meal_plan" as const;
  }

  if (item.sourceModule === "money") {
    return "money" as const;
  }

  if (item.sourceModule === "task") {
    return "task" as const;
  }

  if (item.calendarId === "personal") {
    return "personal" as const;
  }

  return "calendar" as const;
}

function itemTone(item: CalendarDisplayItem) {
  if (item.itemType === "meal") {
    return "border-emerald-200 bg-emerald-50/70";
  }

  if (item.itemType === "prep") {
    return "border-amber-200 bg-amber-50/70";
  }

  return "border-border bg-background";
}

export function CalendarPageClient({
  initialData,
  initialMealPlan,
  recipes,
}: {
  initialData: CalendarViewData;
  initialMealPlan: MealPlan;
  recipes: Recipe[];
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [view, setView] = useState<ViewMode>("month");
  const [anchorDate, setAnchorDate] = useState(today);
  const [selectedDate, setSelectedDate] = useState(today);
  const [data, setData] = useState(initialData);
  const [mealPlan, setMealPlan] = useState(initialMealPlan);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error" | "neutral">("neutral");
  const [busy, setBusy] = useState(false);
  const [loadingView, setLoadingView] = useState(false);
  const [savingVisibility, setSavingVisibility] = useState(false);
  const [visibleCalendarIds, setVisibleCalendarIds] = useState<string[]>(initialData.filterState.visibleCalendarIds);
  const [visibleSources, setVisibleSources] = useState<CalendarFilterSource[]>(initialData.filterState.visibleSources);
  const visibleCalendarIdsRef = useRef<string[]>(initialData.filterState.visibleCalendarIds);
  const visibleSourcesRef = useRef<CalendarFilterSource[]>(initialData.filterState.visibleSources);
  const [presetName, setPresetName] = useState("");
  const [eventDraft, setEventDraft] = useState({
    title: "",
    calendarId: "auto",
    allDay: true,
    startTime: "18:00",
    endTime: "19:00",
    description: "",
    location: "",
    sourceModule: "task" as CalendarModuleSource,
    recurrenceFrequency: "" as CalendarRecurringRule["frequency"] | "",
  });
  const [assistantPrompt, setAssistantPrompt] = useState("");
  const [mealDraft, setMealDraft] = useState({
    mealType: "dinner" as MealType,
    recipeId: "",
    title: "",
    notes: "",
    servings: "4",
  });
  const [prepDraft, setPrepDraft] = useState({
    title: "Meal prep",
    startTime: "15:00",
    endTime: "17:00",
    notes: "",
  });

  const range = useMemo(() => rangeFor(view, anchorDate), [view, anchorDate]);
  const defaultVisibleIds = useMemo(
    () => data.connectedCalendars
      .filter((calendar) => calendar.metadata.isVisibleByDefault || calendar.metadata.isPrimary)
      .map((calendar) => calendar.id),
    [data.connectedCalendars],
  );
  const defaultVisibleSources = useMemo(
    () => SOURCE_FILTERS.map((source) => source.value),
    [],
  );
  const visibleGoogleCalendarCount = useMemo(
    () => data.connectedCalendars.filter((calendar) =>
      calendar.metadata.provider === "google" && visibleCalendarIds.includes(calendar.id),
    ).length,
    [data.connectedCalendars, visibleCalendarIds],
  );
  const visibleSourceCount = visibleCalendarIds.length;
  const activePreset = useMemo(
    () => data.filterPresets.find((preset) => preset.id === data.filterState.activePresetId) || null,
    [data.filterPresets, data.filterState.activePresetId],
  );
  const autoRouteCalendar = useMemo(() => {
    if (eventDraft.sourceModule === "meal_plan" || eventDraft.sourceModule === "meal_prep") {
      return data.calendars.find((calendar) => calendar.id === "meal_planning") || null;
    }

    if (eventDraft.sourceModule === "money") {
      return data.calendars.find((calendar) => calendar.id === "money") || null;
    }

    if (eventDraft.sourceModule === "task" || eventDraft.sourceModule === "assistant") {
      return data.calendars.find((calendar) => calendar.id === "tasks") || null;
    }

    return data.calendars.find((calendar) => calendar.id === "personal") || null;
  }, [data.calendars, eventDraft.sourceModule]);
  const selectedExplicitCalendar = useMemo(
    () => data.calendars.find((calendar) => calendar.id === eventDraft.calendarId) || null,
    [data.calendars, eventDraft.calendarId],
  );
  const resolvedCreateCalendar = eventDraft.calendarId === "auto" ? autoRouteCalendar : selectedExplicitCalendar;

  const datesForView = useMemo(() => {
    if (view === "month") {
      return monthGrid(anchorDate);
    }

    if (view === "week") {
      const from = startOfWeek(anchorDate);
      return Array.from({ length: 7 }).map((_, index) => addDays(from, index));
    }

    return [selectedDate];
  }, [view, anchorDate, selectedDate]);

  useEffect(() => {
    visibleCalendarIdsRef.current = visibleCalendarIds;
  }, [visibleCalendarIds]);

  useEffect(() => {
    visibleSourcesRef.current = visibleSources;
  }, [visibleSources]);

  useEffect(() => {
    setVisibleCalendarIds((current) => {
      const available = data.connectedCalendars.map((calendar) => calendar.id);
      return current.filter((id) => available.includes(id));
    });
  }, [data.connectedCalendars]);

  const visibleItems = useMemo(
    () => data.items.filter((item) => visibleCalendarIds.includes(item.calendarId) && visibleSources.includes(item.sourceCategory)),
    [data.items, visibleCalendarIds, visibleSources],
  );

  const itemsByDate = useMemo(() => {
    const map = new Map<string, CalendarDisplayItem[]>();
    visibleItems.forEach((item) => {
      const key = item.start.slice(0, 10);
      const existing = map.get(key) || [];
      existing.push(item);
      map.set(key, existing);
    });
    return map;
  }, [visibleItems]);

  const selectedItems = itemsByDate.get(selectedDate) || [];
  const writableCalendars = data.calendars.filter((calendar) => calendar.writable);

  const nextFiveDinners = useMemo(() => (
    mealPlan.entries
      .filter((entry) => entry.mealType === "dinner" && entry.date >= today)
      .sort((left, right) => left.date.localeCompare(right.date))
      .slice(0, 5)
  ), [mealPlan.entries, today]);

  async function refreshCalendar(nextVisibleCalendarIds = visibleCalendarIds, nextVisibleSources = visibleSources, options?: { showLoading?: boolean }) {
    try {
      if (options?.showLoading) {
        setLoadingView(true);
      }

      const calendar = await apiFetch<CalendarViewData>(buildCalendarUrl(range.from, range.to, nextVisibleCalendarIds, nextVisibleSources));
      setData(calendar);
      setVisibleCalendarIds(calendar.filterState.visibleCalendarIds);
      setVisibleSources(calendar.filterState.visibleSources);
    } finally {
      if (options?.showLoading) {
        setLoadingView(false);
      }
    }
  }

  async function refreshMealPlan(nextPlan?: MealPlan) {
    if (nextPlan) {
      const saved = await apiFetch<MealPlan>("/api/meal-plan", jsonRequest(nextPlan, { method: "PUT" }));
      setMealPlan(saved);
    } else {
      const saved = await apiFetch<MealPlan>("/api/meal-plan");
      setMealPlan(saved);
    }

    await refreshCalendar(visibleCalendarIds, visibleSources);
  }

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoadingView(true);

      try {
        const calendar = await apiFetch<CalendarViewData>(buildCalendarUrl(range.from, range.to, visibleCalendarIdsRef.current, visibleSourcesRef.current));
        if (!cancelled) {
          setData(calendar);
          setVisibleCalendarIds(calendar.filterState.visibleCalendarIds);
          setVisibleSources(calendar.filterState.visibleSources);
        }
      } catch {
        if (!cancelled) {
          setMessage("Failed to refresh the calendar view.");
          setMessageTone("error");
        }
      } finally {
        if (!cancelled) {
          setLoadingView(false);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [range.from, range.to]);

  async function persistFilters(nextVisibleCalendarIds: string[], nextVisibleSources: CalendarFilterSource[]) {
    return apiFetch<CalendarFilterState>(
      "/api/calendar/preferences",
      jsonRequest({ visibleCalendarIds: nextVisibleCalendarIds, visibleSources: nextVisibleSources }, { method: "PUT" }),
    );
  }

  async function applyFilterState(nextVisibleCalendarIds: string[], nextVisibleSources: CalendarFilterSource[]) {
    const previousVisibleCalendarIds = visibleCalendarIds;
    const previousVisibleSources = visibleSources;
    setVisibleCalendarIds(nextVisibleCalendarIds);
    setVisibleSources(nextVisibleSources);
    setSavingVisibility(true);
    setMessage("");

    try {
      const saved = await persistFilters(nextVisibleCalendarIds, nextVisibleSources);
      setVisibleCalendarIds(saved.visibleCalendarIds);
      setVisibleSources(saved.visibleSources);
      try {
        await refreshCalendar(saved.visibleCalendarIds, saved.visibleSources, { showLoading: true });
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Calendar visibility was saved, but the planner could not be refreshed.");
        setMessageTone("error");
      }
    } catch (error) {
      setVisibleCalendarIds(previousVisibleCalendarIds);
      setVisibleSources(previousVisibleSources);
      setMessage(error instanceof Error ? error.message : "Failed to save calendar visibility.");
      setMessageTone("error");
    } finally {
      setSavingVisibility(false);
    }
  }

  async function ensureVisibleCalendars(calendarIds: string[], sourceCategories: CalendarFilterSource[]) {
    const nextVisibleCalendarIds = [...new Set([...visibleCalendarIds, ...calendarIds])];
    const nextVisibleSources = [...new Set([...visibleSources, ...sourceCategories])] as CalendarFilterSource[];
    if (nextVisibleCalendarIds.length === visibleCalendarIds.length && nextVisibleSources.length === visibleSources.length) {
      await refreshCalendar(nextVisibleCalendarIds, nextVisibleSources, { showLoading: true });
      return;
    }

    const saved = await persistFilters(nextVisibleCalendarIds, nextVisibleSources);
    setVisibleCalendarIds(saved.visibleCalendarIds);
    setVisibleSources(saved.visibleSources);
    await refreshCalendar(saved.visibleCalendarIds, saved.visibleSources, { showLoading: true });
  }

  async function createEvent() {
    setBusy(true);
    setMessage("");

    try {
      const start = eventDraft.allDay ? selectedDate : `${selectedDate}T${eventDraft.startTime}:00`;
      const end = eventDraft.allDay ? selectedDate : `${selectedDate}T${eventDraft.endTime}:00`;
      const recurrenceRule = eventDraft.recurrenceFrequency
        ? { frequency: eventDraft.recurrenceFrequency, interval: 1 }
        : undefined;
      const response = await apiFetch<{ event: { sourceModule: CalendarModuleSource; calendarId: string }; calendar: { id: string; label: string } }>(
        "/api/calendar",
        jsonRequest({
          calendarId: eventDraft.calendarId,
          title: eventDraft.title,
          start,
          end,
          allDay: eventDraft.allDay,
          description: eventDraft.description,
          location: eventDraft.location,
          sourceModule: eventDraft.sourceModule,
          recurrenceRule,
        }, { method: "POST" }),
      );

      await ensureVisibleCalendars(
        [`local:${response.calendar.id.toLowerCase()}`],
        [sourceCategoryForItem({ sourceModule: response.event.sourceModule, calendarId: response.event.calendarId })],
      );
      setMessage(`Event created in ${response.calendar.label} and the calendar view was refreshed.`);
      setMessageTone("success");
      setEventDraft((current) => ({ ...current, title: "", description: "", location: "", recurrenceFrequency: "" }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to create event.");
      setMessageTone("error");
    } finally {
      setBusy(false);
    }
  }

  async function createAssistantEvent() {
    setBusy(true);
    setMessage("");

    try {
      const response = await apiFetch<{ event: { sourceModule: CalendarModuleSource; calendarId: string }; calendar: { id: string; label: string } }>(
        "/api/calendar/assistant",
        jsonRequest({
          prompt: assistantPrompt,
          selectedDate,
        }, { method: "POST" }),
      );

      await ensureVisibleCalendars(
        [`local:${response.calendar.id.toLowerCase()}`],
        [sourceCategoryForItem({ sourceModule: response.event.sourceModule, calendarId: response.event.calendarId })],
      );
      setAssistantPrompt("");
      setMessage(`Assistant event created in ${response.calendar.label} and the calendar view was refreshed.`);
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Assistant event creation failed.");
      setMessageTone("error");
    } finally {
      setBusy(false);
    }
  }

  async function saveCurrentPreset() {
    if (!presetName.trim()) {
      setMessage("Preset name is required.");
      setMessageTone("error");
      return;
    }

    setBusy(true);
    setMessage("");

    try {
      const response = await apiFetch<{ presets: CalendarFilterPreset[] }>(
        "/api/calendar/filter-presets",
        jsonRequest({
          name: presetName,
          visibleCalendarIds,
          visibleSources,
        }, { method: "POST" }),
      );
      const nextPreset = response.presets.find((preset) => preset.name.toLowerCase() === presetName.trim().toLowerCase()) || null;
      setData((current) => ({
        ...current,
        filterPresets: response.presets,
        filterState: {
          ...current.filterState,
          activePresetId: nextPreset?.id || current.filterState.activePresetId,
        },
      }));
      setPresetName("");
      setMessage("Filter preset saved.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save preset.");
      setMessageTone("error");
    } finally {
      setBusy(false);
    }
  }

  async function deletePreset(id: string) {
    setBusy(true);
    setMessage("");

    try {
      const response = await apiFetch<{ presets: CalendarFilterPreset[] }>(`/api/calendar/filter-presets?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      setData((current) => ({
        ...current,
        filterPresets: response.presets,
        filterState: {
          ...current.filterState,
          activePresetId: current.filterState.activePresetId === id ? "" : current.filterState.activePresetId,
        },
      }));
      setMessage("Filter preset removed.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to delete preset.");
      setMessageTone("error");
    } finally {
      setBusy(false);
    }
  }

  async function addMealToDate() {
    setBusy(true);
    setMessage("");

    try {
      const recipe = recipes.find((item) => item.id === mealDraft.recipeId);
      const nextPlan: MealPlan = {
        ...mealPlan,
        entries: [
          ...mealPlan.entries,
          {
            id: `meal_${Date.now()}`,
            date: selectedDate,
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
      };

      await refreshMealPlan(nextPlan);
      setMealDraft({ mealType: "dinner", recipeId: "", title: "", notes: "", servings: "4" });
      setMessage("Meal added to the selected date.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save meal.");
      setMessageTone("error");
    } finally {
      setBusy(false);
    }
  }

  async function addPrepSession() {
    setBusy(true);
    setMessage("");

    try {
      const nextPlan: MealPlan = {
        ...mealPlan,
        prepSessions: [
          ...mealPlan.prepSessions,
          {
            id: `prep_${Date.now()}`,
            title: prepDraft.title,
            date: selectedDate,
            startTime: prepDraft.startTime,
            endTime: prepDraft.endTime,
            linkedMealPlanEntryIds: mealPlan.entries.filter((entry) => entry.date === selectedDate).map((entry) => entry.id),
            notes: prepDraft.notes,
            sourceType: "manual",
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
      };

      await refreshMealPlan(nextPlan);
      setPrepDraft({ title: "Meal prep", startTime: "15:00", endTime: "17:00", notes: "" });
      setMessage("Prep session added to the selected date.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save prep session.");
      setMessageTone("error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Calendar"
        title="Calendar and planning"
        description="See meals, prep sessions, and backend-created events in one place. New events go through Jarbis, then the target calendar refreshes right away."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => setAnchorDate(shiftAnchorDate(view, anchorDate, -1))}>Previous</Button>
            <Button variant="outline" onClick={() => { setAnchorDate(today); setSelectedDate(today); }}>Today</Button>
            <Button variant="outline" onClick={() => setAnchorDate(shiftAnchorDate(view, anchorDate, 1))}>Next</Button>
            <Input
              type="date"
              value={selectedDate}
              onChange={(event) => {
                setSelectedDate(event.target.value);
                setAnchorDate(event.target.value);
              }}
              className="w-40"
            />
            <div className="flex gap-2">
              <Button variant={view === "month" ? "default" : "outline"} onClick={() => setView("month")}>Month</Button>
              <Button variant={view === "week" ? "default" : "outline"} onClick={() => setView("week")}>Week</Button>
              <Button variant={view === "day" ? "default" : "outline"} onClick={() => setView("day")}>Day</Button>
            </div>
          </div>
        }
      />

      {message ? <FeedbackMessage tone={messageTone} message={message} /> : null}

      <section className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <CardTitle className="text-xl">Planner view</CardTitle>
                <CardDescription>{formatRangeLabel(view, anchorDate, range.from, range.to)}</CardDescription>
              </div>
              <div className="space-y-2 text-right">
                <div className="flex items-center justify-end gap-2">
                  <StatusBadge status={data.sync.providerStatus} />
                </div>
                <p className="max-w-sm text-sm text-muted-foreground">{data.sync.detail}</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-background px-4 py-3 text-sm">
              <div className="text-muted-foreground">
                Viewing {visibleSourceCount} of {data.connectedCalendars.length} sources
                {visibleGoogleCalendarCount > 0 ? ` · ${visibleGoogleCalendarCount} Google calendar${visibleGoogleCalendarCount === 1 ? "" : "s"} active` : ""}
                {visibleSources.length > 0 ? ` · ${visibleSources.map(sourceLabel).join(", ")}` : " · all source overlays hidden"}
              </div>
              <div className="flex items-center gap-2">
                {activePreset ? <StatusBadge status="active" /> : null}
                {activePreset ? <span className="text-muted-foreground">{activePreset.name}</span> : null}
                {loadingView ? <span className="text-muted-foreground">Refreshing planner…</span> : null}
              </div>
            </div>

            {view === "month" ? (
              <div className="grid grid-cols-7 gap-3">
                {datesForView.map((date) => {
                  const items = itemsByDate.get(date) || [];
                  const inMonth = date.slice(0, 7) === anchorDate.slice(0, 7);
                  return (
                    <button
                      key={date}
                      type="button"
                      onClick={() => setSelectedDate(date)}
                      className={`min-h-32 rounded-2xl border p-3 text-left transition ${
                        selectedDate === date ? "border-primary bg-primary/5" : "border-border bg-background"
                      } ${inMonth ? "" : "opacity-60"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{new Date(`${date}T12:00:00`).getDate()}</span>
                        {date === today ? <span className="text-[11px] text-primary">Today</span> : null}
                      </div>
                      <div className="mt-3 space-y-2">
                        {items.slice(0, 3).map((item) => (
                          <div key={item.id} className={`rounded-xl border px-2 py-1 text-xs ${itemTone(item)}`}>
                            <span className="mr-2 inline-block h-2 w-2 rounded-full align-middle" style={{ backgroundColor: item.calendarColor || "#64748b" }} />
                            {item.title}
                          </div>
                        ))}
                        {items.length > 3 ? <div className="text-xs text-muted-foreground">+{items.length - 3} more</div> : null}
                        {items.length === 0 ? <div className="text-xs text-muted-foreground">No items</div> : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className={`grid gap-4 ${view === "week" ? "md:grid-cols-7" : ""}`}>
                {datesForView.map((date) => {
                  const items = itemsByDate.get(date) || [];
                  return (
                    <button
                      key={date}
                      type="button"
                      onClick={() => setSelectedDate(date)}
                      className={`rounded-2xl border border-border bg-background p-4 text-left ${selectedDate === date ? "ring-2 ring-primary/30" : ""}`}
                    >
                      <div className="font-medium">{formatDateLabel(date)}</div>
                      <div className="mt-3 space-y-3">
                        {items.length > 0 ? items.map((item) => (
                          <div key={item.id} className={`rounded-xl border px-3 py-2 text-sm ${itemTone(item)}`}>
                            <div className="font-medium">{item.title}</div>
                            <div className="mt-1 text-xs text-muted-foreground">
                              {item.allDay ? "All day" : `${formatTime(item.start)} - ${formatTime(item.end)}`}
                            </div>
                            <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                              <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: item.calendarColor || "#64748b" }} />
                              <span>{item.calendarLabel}</span>
                              <span>·</span>
                              <span>{sourceLabel(item.sourceCategory)}</span>
                            </div>
                          </div>
                        )) : <div className="text-sm text-muted-foreground">Nothing scheduled.</div>}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {!loadingView && visibleCalendarIds.length === 0 ? (
              <EmptyState
                title="No calendars selected"
                detail="Turn on one or more sources in the calendar list to repopulate the planner."
              />
            ) : null}

            {!loadingView && visibleSources.length === 0 ? (
              <EmptyState
                title="No source overlays selected"
                detail="Turn on one or more source filters to show personal events, meals, tasks, assistant items, or money overlays."
              />
            ) : null}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="rounded-3xl border-border bg-card/90">
            <CardHeader>
              <CardTitle className="text-xl">Selected date</CardTitle>
              <CardDescription>{formatDateLabel(selectedDate)}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {selectedItems.length > 0 ? selectedItems.map((item) => (
                <div key={item.id} className={`rounded-2xl border px-4 py-3 ${itemTone(item)}`}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="font-medium">{item.title}</div>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="inline-block h-2 w-2 rounded-full" style={{ backgroundColor: item.calendarColor || "#64748b" }} />
                      <span>{item.calendarLabel || calendarLabel(data, item.calendarId)}</span>
                    </div>
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {item.notes || (item.allDay ? "All day" : `${formatTime(item.start)} - ${formatTime(item.end)}`)}
                  </p>
                  <div className="mt-2 text-xs text-muted-foreground">
                    {item.itemType.replace("_", " ")} · {sourceLabel(item.sourceCategory)} · {item.provider === "google" ? "Google" : "Local"}
                  </div>
                </div>
              )) : (
                <EmptyState
                  title={visibleCalendarIds.length === 0 ? "Nothing visible on this date" : "No items on this date"}
                  detail={visibleCalendarIds.length === 0
                    ? "Turn a calendar source back on to see events, meals, or prep blocks here."
                    : "There are no events, meals, or prep sessions scheduled for this date yet."}
                />
              )}
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-border bg-card/90">
            <CardHeader>
              <CardTitle className="text-xl">Calendar sources and overlays</CardTitle>
              <CardDescription>Choose which calendars and planning layers are visible. These filters persist separately from write-target routing.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-background px-4 py-3">
                <div className="text-sm text-muted-foreground">
                  {visibleSourceCount} visible · {data.connectedCalendars.filter((calendar) => calendar.metadata.provider === "google").length} Google sources · {data.connectedCalendars.filter((calendar) => calendar.metadata.provider === "local").length} Jarbis overlays
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={savingVisibility}
                    onClick={() => void applyFilterState(data.connectedCalendars.map((calendar) => calendar.id), visibleSources)}
                  >
                    Show all
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={savingVisibility}
                    onClick={() => void applyFilterState([], visibleSources)}
                  >
                    Hide all
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={savingVisibility}
                    onClick={() => void applyFilterState(defaultVisibleIds, defaultVisibleSources)}
                  >
                    Reset defaults
                  </Button>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-background px-4 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-medium">Planning overlays</div>
                    <p className="text-sm text-muted-foreground">Filter by where items came from: personal context, meals, money, tasks, assistant actions, or general calendar events.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {SOURCE_FILTERS.map((source) => {
                      const active = visibleSources.includes(source.value);
                      return (
                        <Button
                          key={source.value}
                          type="button"
                          variant={active ? "default" : "outline"}
                          size="sm"
                          disabled={savingVisibility}
                          onClick={() => {
                            const nextSources = active
                              ? visibleSources.filter((item) => item !== source.value)
                              : [...visibleSources, source.value];
                            void applyFilterState(visibleCalendarIds, nextSources);
                          }}
                        >
                          {source.label}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-border bg-background px-4 py-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="font-medium">Filter presets</div>
                    <p className="text-sm text-muted-foreground">Save common combinations like meal planning, workweek planning, or money review.</p>
                  </div>
                  {activePreset ? <StatusBadge status="active" /> : null}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {data.filterPresets.length > 0 ? data.filterPresets.map((preset) => {
                    const active = preset.id === data.filterState.activePresetId;
                    return (
                      <div key={preset.id} className={`flex items-center gap-2 rounded-full border px-3 py-1 text-sm ${active ? "border-primary bg-primary/10" : "border-border bg-background"}`}>
                        <button type="button" className="font-medium" onClick={() => void applyFilterState(preset.visibleCalendarIds, preset.visibleSources)}>
                          {preset.name}
                        </button>
                        <button type="button" className="text-muted-foreground" onClick={() => void deletePreset(preset.id)} aria-label={`Delete ${preset.name}`}>
                          ×
                        </button>
                      </div>
                    );
                  }) : <p className="text-sm text-muted-foreground">No saved presets yet.</p>}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Input value={presetName} onChange={(event) => setPresetName(event.target.value)} placeholder="Save current filter set as..." className="max-w-xs" />
                  <Button type="button" variant="outline" onClick={saveCurrentPreset} disabled={busy || !presetName.trim()}>
                    Save preset
                  </Button>
                </div>
              </div>

              {data.connectedCalendars.length === 0 ? (
                <EmptyState title="No calendar sources available" detail={data.sync.detail} />
              ) : data.connectedCalendars.map((calendar) => {
                const isVisible = visibleCalendarIds.includes(calendar.id);
                return (
                  <div key={calendar.id} className="rounded-2xl border border-border bg-background px-4 py-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 font-medium">
                          <span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: calendar.metadata.color || "#64748b" }} />
                          <span className="truncate">{calendar.name}</span>
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">
                          {calendar.metadata.provider === "google" ? "Google Calendar" : "Jarbis overlay"} · {accessLabel(calendar.metadata.isReadOnly, calendar.metadata.isWritable)} · {calendar.metadata.accessRole}
                        </div>
                        {calendar.metadata.description ? (
                          <p className="mt-2 text-xs text-muted-foreground">{calendar.metadata.description}</p>
                        ) : null}
                        {calendar.metadata.moduleBadges.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {calendar.metadata.moduleBadges.map((badge) => (
                              <span key={badge} className="rounded-full border border-border px-2 py-1 text-[11px] text-muted-foreground">
                                {badge}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <StatusBadge status={isVisible ? "included" : "excluded"} />
                        {calendar.metadata.isPrimary ? (
                          <span className="text-[11px] text-muted-foreground">Primary</span>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <label className="flex items-center gap-2 text-sm text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={isVisible}
                          disabled={savingVisibility}
                          onChange={(event) => {
                            const nextVisibleCalendarIds = event.target.checked
                              ? [...new Set([...visibleCalendarIds, calendar.id])]
                              : visibleCalendarIds.filter((id) => id !== calendar.id);
                            void applyFilterState(nextVisibleCalendarIds, visibleSources);
                          }}
                        />
                        {isVisible ? "Visible in planner" : "Hidden from planner"}
                      </label>
                      <span className="text-xs text-muted-foreground">
                        {calendar.metadata.provider === "google" ? `Google id: ${calendar.metadata.externalCalendarId}` : "Stored inside Jarbis"}
                      </span>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-border bg-card/90">
            <CardHeader>
              <CardTitle className="text-xl">Assistant action</CardTitle>
              <CardDescription>Ask Jarbis to create a meal-prep or planning event. The backend validates the structured action before writing.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea
                value={assistantPrompt}
                onChange={(event) => setAssistantPrompt(event.target.value)}
                placeholder="Create a meal prep block this Sunday from 3pm to 5pm."
              />
              <Button onClick={createAssistantEvent} disabled={busy || !assistantPrompt.trim()} className="w-full">
                {busy ? "Working..." : "Create with assistant"}
              </Button>
            </CardContent>
          </Card>
        </div>
      </section>

      <section className="grid gap-6 xl:grid-cols-3">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Add meal</CardTitle>
            <CardDescription>Assign breakfast, lunch, dinner, or snacks to any exact date.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="text-sm text-muted-foreground">Selected date: {formatDateLabel(selectedDate)}</div>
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
            <Button onClick={addMealToDate} disabled={busy} className="w-full">{busy ? "Saving..." : "Add meal to date"}</Button>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Add prep session</CardTitle>
            <CardDescription>Create meal-prep time blocks on the exact days you want to cook or batch prep.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="text-sm text-muted-foreground">Selected date: {formatDateLabel(selectedDate)}</div>
            <Input value={prepDraft.title} onChange={(event) => setPrepDraft((current) => ({ ...current, title: event.target.value }))} placeholder="Prep session title" />
            <div className="grid gap-3 md:grid-cols-2">
              <Input type="time" value={prepDraft.startTime} onChange={(event) => setPrepDraft((current) => ({ ...current, startTime: event.target.value }))} />
              <Input type="time" value={prepDraft.endTime} onChange={(event) => setPrepDraft((current) => ({ ...current, endTime: event.target.value }))} />
            </div>
            <Textarea value={prepDraft.notes} onChange={(event) => setPrepDraft((current) => ({ ...current, notes: event.target.value }))} placeholder="Prep notes" />
            <Button onClick={addPrepSession} disabled={busy} className="w-full">{busy ? "Saving..." : "Add prep session"}</Button>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Create event</CardTitle>
            <CardDescription>Jarbis can auto-route new events to the mapped calendar for tasks, meal planning, or assistant actions, then refresh the planner immediately.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {writableCalendars.length === 0 ? (
              <EmptyState title="No writable calendars" detail="Turn on a writable tasks or meal-planning calendar in Settings, or keep using the local calendar fallback." />
            ) : (
              <>
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={eventDraft.sourceModule}
                  onChange={(event) => setEventDraft((current) => ({ ...current, sourceModule: event.target.value as CalendarModuleSource }))}
                >
                  {EVENT_SOURCE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={eventDraft.calendarId}
                  onChange={(event) => setEventDraft((current) => ({ ...current, calendarId: event.target.value }))}
                >
                  <option value="auto">
                    {resolvedCreateCalendar ? `Auto route to ${resolvedCreateCalendar.label}` : "Auto route"}
                  </option>
                  {writableCalendars.map((calendar) => (
                    <option key={calendar.id} value={calendar.id}>{calendar.label}</option>
                  ))}
                </select>
                <div className="rounded-2xl border border-border bg-background px-4 py-3 text-sm text-muted-foreground">
                  {resolvedCreateCalendar
                    ? `Current route: ${resolvedCreateCalendar.label}${resolvedCreateCalendar.writable ? "" : " (read-only)"}.`
                    : "No calendar route is currently available for this event type."}
                </div>
                <Input value={eventDraft.title} onChange={(event) => setEventDraft((current) => ({ ...current, title: event.target.value }))} placeholder="Event title" />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={eventDraft.allDay} onChange={(event) => setEventDraft((current) => ({ ...current, allDay: event.target.checked }))} />
                  All day
                </label>
                {!eventDraft.allDay ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    <Input type="time" value={eventDraft.startTime} onChange={(event) => setEventDraft((current) => ({ ...current, startTime: event.target.value }))} />
                    <Input type="time" value={eventDraft.endTime} onChange={(event) => setEventDraft((current) => ({ ...current, endTime: event.target.value }))} />
                  </div>
                ) : null}
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={eventDraft.recurrenceFrequency}
                  onChange={(event) => setEventDraft((current) => ({ ...current, recurrenceFrequency: event.target.value as CalendarRecurringRule["frequency"] | "" }))}
                >
                  {RECURRENCE_OPTIONS.map((option) => (
                    <option key={option.value || "none"} value={option.value}>{option.label}</option>
                  ))}
                </select>
                <Textarea value={eventDraft.description} onChange={(event) => setEventDraft((current) => ({ ...current, description: event.target.value }))} placeholder="Description" />
                <Input value={eventDraft.location} onChange={(event) => setEventDraft((current) => ({ ...current, location: event.target.value }))} placeholder="Location" />
                <p className="text-xs text-muted-foreground">
                  Recurring rules are stored in the backend contract now. For this pass, Jarbis supports a simple repeat frequency and prepares the event for cleaner future sync behavior.
                </p>
                <Button onClick={createEvent} disabled={busy || !eventDraft.title.trim() || !resolvedCreateCalendar?.writable} className="w-full">{busy ? "Creating..." : "Create event"}</Button>
              </>
            )}
          </CardContent>
        </Card>
      </section>

      <section>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Next 5 dinners</CardTitle>
            <CardDescription>The old five-day rhythm still lives here, but it now sits on top of flexible dated meal entries.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-5">
            {nextFiveDinners.length > 0 ? nextFiveDinners.map((entry) => (
              <div key={entry.id} className="rounded-2xl border border-border bg-background px-4 py-4">
                <div className="text-sm font-medium">{entry.date}</div>
                <p className="mt-2 text-sm text-muted-foreground">{entry.title || entry.recipeName || "No dinner set"}</p>
              </div>
            )) : (
              <div className="md:col-span-5">
                <EmptyState title="No dinners planned yet" detail="Add a dated dinner plan above, and your next five dinners will show up here automatically." />
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
