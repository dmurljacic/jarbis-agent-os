"use client";

import { useState } from "react";
import { EmptyState } from "@/components/app/empty-state";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch, jsonRequest } from "@/lib/api";
import { buildStreamingDashboard, createDefaultStreamingData } from "@/lib/streaming";
import type {
  StreamingDashboard,
  StreamingData,
  StreamingDiscoverItem,
  StreamingPreference,
  StreamingRecommendation,
  StreamingReleaseItem,
  StreamingTitle,
  StreamingTitlePriority,
  StreamingTitleStatus,
  StreamingTitleType,
} from "@/lib/types";

type StreamingDraft = {
  id?: string;
  title: string;
  type: StreamingTitleType;
  year: string;
  genres: string;
  provider: string;
  status: StreamingTitleStatus;
  externalRating: string;
  userRating: string;
  liked: "neutral" | "liked" | "disliked";
  priority: StreamingTitlePriority;
  notes: string;
  seasonsWatched: string;
  currentSeason: string;
  currentEpisode: string;
  progressNotes: string;
  lastWatchedAt: string;
  dateWatched: string;
  rewatch: boolean;
};

function nowIso() {
  return new Date().toISOString();
}

function todayDate() {
  return new Date().toISOString().slice(0, 10);
}

function formatDate(value: string) {
  if (!value) {
    return "Not set";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatLikedValue(value: StreamingTitle["liked"]) {
  if (value === true) {
    return "liked";
  }

  if (value === false) {
    return "disliked";
  }

  return "neutral";
}

function formatTitleType(type: StreamingTitleType) {
  return type === "movie" ? "Movie" : "Show";
}

function formatReaction(value: StreamingTitle["liked"]) {
  if (value === true) {
    return "Liked";
  }

  if (value === false) {
    return "Disliked";
  }

  return "No reaction";
}

function formatProgressSummary(title: StreamingTitle) {
  if (title.type === "movie") {
    return "Movie";
  }

  return `Season ${title.watchProgress.currentSeason}, episode ${title.watchProgress.currentEpisode}`;
}

function formatProgressDetail(title: StreamingTitle) {
  if (title.type === "movie") {
    return title.watchProgress.progressNotes || "No viewing notes yet.";
  }

  const finishedText =
    title.watchProgress.seasonsWatched > 0 ? `${title.watchProgress.seasonsWatched} season${title.watchProgress.seasonsWatched === 1 ? "" : "s"} finished` : "No completed seasons yet";
  return `${finishedText}. ${title.watchProgress.progressNotes || "No viewing notes yet."}`;
}

function getRecentActivity(title: StreamingTitle) {
  return Math.max(
    new Date(title.watchProgress.lastWatchedAt || 0).getTime(),
    new Date(title.dateWatched || 0).getTime(),
    new Date(title.dateAdded || 0).getTime(),
  );
}

function getPriorityRank(priority: StreamingTitlePriority) {
  return { high: 3, medium: 2, low: 1 }[priority];
}

function getRecommendationTone(score: number) {
  if (score >= 8) {
    return {
      label: "Strong fit",
      className: "border-emerald-200 bg-emerald-50 text-emerald-800",
    };
  }

  if (score >= 5) {
    return {
      label: "Good fit",
      className: "border-amber-200 bg-amber-50 text-amber-800",
    };
  }

  return {
    label: "Worth a look",
    className: "border-border bg-background text-muted-foreground",
  };
}

function compareTitles(left: StreamingTitle, right: StreamingTitle, sortBy: "recent" | "title" | "year" | "priority" | "rating") {
  if (sortBy === "title") {
    return left.title.localeCompare(right.title);
  }

  if (sortBy === "year") {
    return right.year - left.year || left.title.localeCompare(right.title);
  }

  if (sortBy === "priority") {
    return getPriorityRank(right.priority) - getPriorityRank(left.priority) || left.title.localeCompare(right.title);
  }

  if (sortBy === "rating") {
    return right.userRating - left.userRating || left.title.localeCompare(right.title);
  }

  return getRecentActivity(right) - getRecentActivity(left) || left.title.localeCompare(right.title);
}

function createDraft(title?: StreamingTitle): StreamingDraft {
  return {
    id: title?.id,
    title: title?.title || "",
    type: title?.type || "movie",
    year: title ? String(title.year) : String(new Date().getFullYear()),
    genres: title?.genres.join(", ") || "",
    provider: title?.provider || "",
    status: title?.status || "watchlist",
    externalRating: title?.externalRating || "",
    userRating: title && title.userRating > 0 ? String(title.userRating) : "",
    liked: formatLikedValue(title?.liked ?? null),
    priority: title?.priority || "medium",
    notes: title?.notes || "",
    seasonsWatched: title ? String(title.watchProgress.seasonsWatched) : "0",
    currentSeason: title ? String(title.watchProgress.currentSeason) : "1",
    currentEpisode: title ? String(title.watchProgress.currentEpisode) : "1",
    progressNotes: title?.watchProgress.progressNotes || "",
    lastWatchedAt: title?.watchProgress.lastWatchedAt || "",
    dateWatched: title?.dateWatched || "",
    rewatch: title?.rewatch || false,
  };
}

function createPreferenceDraft(preferences: StreamingPreference) {
  return {
    favoriteGenres: preferences.favoriteGenres.join(", "),
    preferredProviders: preferences.preferredProviders.join(", "),
    preferredTypes: preferences.preferredTypes,
    minimumYear: String(preferences.minimumYear),
    minimumRating: String(preferences.minimumRating),
  };
}

function normalizeLiked(value: StreamingDraft["liked"]) {
  if (value === "liked") {
    return true;
  }

  if (value === "disliked") {
    return false;
  }

  return null;
}

function parseCommaList(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function StreamingPageClient({ initialDashboard }: { initialDashboard: StreamingDashboard }) {
  const [data, setData] = useState<StreamingData>(initialDashboard.data || createDefaultStreamingData());
  const [draft, setDraft] = useState<StreamingDraft>(createDraft());
  const [preferenceDraft, setPreferenceDraft] = useState(createPreferenceDraft(initialDashboard.data.preferences));
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error" | "neutral">("neutral");
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | StreamingTitleStatus>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | StreamingTitleType>("all");
  const [providerFilter, setProviderFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"recent" | "title" | "year" | "priority" | "rating">("recent");

  const dashboard = buildStreamingDashboard(data, initialDashboard.providers);
  const allTitles = dashboard.data.titles;
  const totalInProgress = allTitles.filter((title) => title.status === "in_progress").length;
  const totalWatchlist = allTitles.filter((title) => title.status === "watchlist").length;
  const totalWatched = allTitles.filter((title) => title.status === "watched").length;
  const totalLiked = allTitles.filter((title) => title.liked === true).length;
  const providerOptions = [...new Set(allTitles.map((title) => title.provider).filter(Boolean))].sort((left, right) => left.localeCompare(right));
  const searchTerm = search.trim().toLowerCase();
  const hasActiveFilters = Boolean(searchTerm) || statusFilter !== "all" || typeFilter !== "all" || providerFilter !== "all" || sortBy !== "recent";
  const filteredSavedTitles = allTitles
    .filter((title) => {
      const haystack = [title.title, title.provider, title.notes, String(title.year), ...title.genres].join(" ").toLowerCase();
      return searchTerm ? haystack.includes(searchTerm) : true;
    })
    .filter((title) => (statusFilter === "all" ? true : title.status === statusFilter))
    .filter((title) => (typeFilter === "all" ? true : title.type === typeFilter))
    .filter((title) => (providerFilter === "all" ? true : title.provider === providerFilter))
    .sort((left, right) => compareTitles(left, right, sortBy));
  const continueWatching = filteredSavedTitles
    .filter((title) => title.status === "in_progress")
    .sort((left, right) => getRecentActivity(right) - getRecentActivity(left));
  const watchlist = filteredSavedTitles.filter((title) => title.status === "watchlist");
  const watchedHistory = filteredSavedTitles
    .filter((title) => title.status === "watched")
    .sort((left, right) => (right.dateWatched || "").localeCompare(left.dateWatched || "") || compareTitles(left, right, sortBy));
  const dropped = filteredSavedTitles.filter((title) => title.status === "dropped");
  const preferenceSignalCount = dashboard.data.preferences.favoriteGenres.length + dashboard.data.preferences.preferredProviders.length;
  const historySignalCount = allTitles.filter((title) => title.liked === true || title.userRating >= 7).length;

  function touchData(nextTitles: StreamingTitle[] | ((currentTitles: StreamingTitle[]) => StreamingTitle[])) {
    setData((current) => ({
      ...current,
      titles: typeof nextTitles === "function" ? nextTitles(current.titles) : nextTitles,
      updatedAt: nowIso(),
    }));
  }

  function resetFilters() {
    setSearch("");
    setStatusFilter("all");
    setTypeFilter("all");
    setProviderFilter("all");
    setSortBy("recent");
  }

  async function savePreferences() {
    if (preferenceDraft.preferredTypes.length === 0) {
      setMessage("Select at least one title type for recommendations.");
      setMessageTone("error");
      return;
    }

    try {
      setSaving(true);
      setMessage("");
      const nextData: StreamingData = {
        ...data,
        preferences: {
          favoriteGenres: parseCommaList(preferenceDraft.favoriteGenres),
          preferredProviders: parseCommaList(preferenceDraft.preferredProviders),
          preferredTypes: preferenceDraft.preferredTypes,
          minimumYear: Number(preferenceDraft.minimumYear || 2000),
          minimumRating: Number(preferenceDraft.minimumRating || 0),
        },
      };
      const saved = await apiFetch<StreamingData>("/api/streaming", jsonRequest(nextData, { method: "PUT" }));
      setData(saved);
      setPreferenceDraft(createPreferenceDraft(saved.preferences));
      setMessage("Streaming preferences saved.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save streaming preferences.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  async function saveTitle() {
    const trimmedTitle = draft.title.trim();
    if (!trimmedTitle) {
      setMessage("Title is required.");
      setMessageTone("error");
      return;
    }

    const year = Number(draft.year || new Date().getFullYear());
    if (!Number.isFinite(year) || year < 1900 || year > new Date().getFullYear() + 2) {
      setMessage("Enter a valid year.");
      setMessageTone("error");
      return;
    }

    const userRating = draft.userRating ? Number(draft.userRating) : 0;
    if (!Number.isFinite(userRating) || userRating < 0 || userRating > 10) {
      setMessage("Your rating must be between 0 and 10.");
      setMessageTone("error");
      return;
    }

    const seasonsWatched = Number(draft.seasonsWatched || 0);
    const currentSeason = Number(draft.currentSeason || 1);
    const currentEpisode = Number(draft.currentEpisode || 1);
    if (draft.type === "show" && (!Number.isFinite(seasonsWatched) || seasonsWatched < 0 || !Number.isFinite(currentSeason) || currentSeason < 1 || !Number.isFinite(currentEpisode) || currentEpisode < 1)) {
      setMessage("Show progress needs valid season and episode numbers.");
      setMessageTone("error");
      return;
    }

    const payload = {
      title: trimmedTitle,
      type: draft.type,
      year,
      genres: parseCommaList(draft.genres),
      provider: draft.provider.trim(),
      status: draft.status,
      externalRating: draft.externalRating.trim(),
      userRating,
      liked: normalizeLiked(draft.liked),
      priority: draft.priority,
      notes: draft.notes.trim(),
      watchProgress: {
        seasonsWatched: draft.type === "show" ? seasonsWatched : 0,
        currentSeason: draft.type === "show" ? currentSeason : 1,
        currentEpisode: draft.type === "show" ? currentEpisode : 1,
        progressNotes: draft.progressNotes.trim(),
        lastWatchedAt: draft.lastWatchedAt || "",
      },
      dateWatched: draft.status === "watched" ? draft.dateWatched || todayDate() : draft.dateWatched,
      rewatch: draft.rewatch,
      sourceType: "manual" as const,
    };

    try {
      setSaving(true);
      setMessage("");

      if (draft.id) {
        const updated = await apiFetch<StreamingTitle>(`/api/streaming/${draft.id}`, jsonRequest(payload, { method: "PUT" }));
        touchData((currentTitles) => currentTitles.map((title) => (title.id === updated.id ? updated : title)));
        setDraft(createDraft());
        setMessage("Streaming title updated.");
      } else {
        const created = await apiFetch<StreamingTitle>("/api/streaming", jsonRequest(payload, { method: "POST" }));
        touchData((currentTitles) => [created, ...currentTitles]);
        setDraft(createDraft());
        setMessage("Streaming title added.");
      }

      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save streaming title.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  async function patchTitle(title: StreamingTitle, patch: Partial<StreamingTitle>, successMessage: string, errorMessage: string) {
    try {
      setSaving(true);
      setMessage("");
      const updated = await apiFetch<StreamingTitle>(
        `/api/streaming/${title.id}`,
        jsonRequest(
          {
            ...title,
            ...patch,
            watchProgress: {
              ...title.watchProgress,
              ...(patch.watchProgress || {}),
            },
          },
          { method: "PUT" },
        ),
      );

      touchData((currentTitles) => currentTitles.map((item) => (item.id === updated.id ? updated : item)));
      if (draft.id === updated.id) {
        setDraft(createDraft(updated));
      }
      setMessage(successMessage);
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : errorMessage);
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  async function deleteTitle(id: string) {
    const confirmed = window.confirm("Remove this title?");
    if (!confirmed) {
      return;
    }

    try {
      setSaving(true);
      setMessage("");
      await apiFetch<{ success: true }>(`/api/streaming/${id}`, { method: "DELETE" });
      touchData((currentTitles) => currentTitles.filter((title) => title.id !== id));
      if (draft.id === id) {
        setDraft(createDraft());
      }
      setMessage("Streaming title removed.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to remove streaming title.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(title: StreamingTitle, status: StreamingTitleStatus) {
    const today = todayDate();
    await patchTitle(
      title,
      {
        status,
        dateWatched: status === "watched" ? title.dateWatched || today : status === "watchlist" ? "" : title.dateWatched,
        watchProgress: {
          ...title.watchProgress,
          lastWatchedAt: status === "in_progress" || status === "watched" ? title.watchProgress.lastWatchedAt || today : title.watchProgress.lastWatchedAt,
        },
      },
      `Moved "${title.title}" to ${status.replace("_", " ")}.`,
      "Failed to update streaming status.",
    );
  }

  async function logSession(title: StreamingTitle) {
    await patchTitle(
      title,
      {
        status: "in_progress",
        watchProgress: {
          ...title.watchProgress,
          lastWatchedAt: todayDate(),
        },
      },
      `Updated recent progress for "${title.title}".`,
      "Failed to update progress.",
    );
  }

  async function advanceEpisode(title: StreamingTitle) {
    if (title.type !== "show") {
      await logSession(title);
      return;
    }

    await patchTitle(
      title,
      {
        status: "in_progress",
        watchProgress: {
          ...title.watchProgress,
          currentEpisode: title.watchProgress.currentEpisode + 1,
          lastWatchedAt: todayDate(),
          seasonsWatched: Math.max(title.watchProgress.seasonsWatched, title.watchProgress.currentSeason - 1),
        },
      },
      `Saved the next episode for "${title.title}".`,
      "Failed to advance episode progress.",
    );
  }

  async function startRewatch(title: StreamingTitle) {
    await patchTitle(
      title,
      {
        status: "in_progress",
        rewatch: true,
        watchProgress: {
          ...title.watchProgress,
          lastWatchedAt: todayDate(),
        },
      },
      `Moved "${title.title}" back into progress.`,
      "Failed to move the title back into progress.",
    );
  }

  async function addSuggestion(item: StreamingRecommendation | StreamingDiscoverItem | StreamingReleaseItem) {
    const alreadyTracked = data.titles.some((title) => title.title.toLowerCase() === item.title.toLowerCase() && title.type === item.type);
    if (alreadyTracked) {
      setMessage(`"${item.title}" is already in your library.`);
      setMessageTone("neutral");
      return;
    }

    try {
      setSaving(true);
      setMessage("");
      const created = await apiFetch<StreamingTitle>(
        "/api/streaming",
        jsonRequest(
          {
            title: item.title,
            type: item.type,
            year: item.year,
            genres: item.genres,
            provider: item.provider,
            status: "watchlist",
            externalRating: "externalRating" in item ? item.externalRating : "",
            priority: "medium",
            notes: "notes" in item ? item.notes : "",
            sourceType: item.sourceType === "mock" ? "mock" : "manual",
          },
          { method: "POST" },
        ),
      );
      touchData((currentTitles) => [created, ...currentTitles]);
      setMessage(`Added "${item.title}" to your watchlist.`);
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to add title to the watchlist.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Streaming"
        title="What should we watch?"
        description="Keep the watchlist tidy, pick up active shows quickly, save what you loved, and give Jarbis enough context to make better picks over time."
      />

      {message ? <FeedbackMessage tone={messageTone} message={message} /> : null}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {[
          { label: "Continue watching", value: String(totalInProgress), detail: "Titles you are actively working through" },
          { label: "Watchlist", value: String(totalWatchlist), detail: "Saved for a future watch night" },
          { label: "Watched", value: String(totalWatched), detail: "Tracked history with ratings and notes" },
          { label: "Liked", value: String(totalLiked), detail: "Positive signals for future picks" },
          { label: "Recommendations", value: String(dashboard.recommendations.length), detail: "Suggestions based on your saved taste" },
        ].map((metric) => (
          <Card key={metric.label} className="rounded-3xl border-border bg-card/90">
            <CardHeader className="pb-3">
              <CardDescription>{metric.label}</CardDescription>
              <CardTitle className="text-3xl">{metric.value}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">{metric.detail}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">{draft.id ? "Edit title" : "Add title"}</CardTitle>
            <CardDescription>Save a movie or show manually, set where it belongs, and capture just enough detail to keep your streaming dashboard useful.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Title</span>
                <Input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="The Bear" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Platform</span>
                <Input value={draft.provider} onChange={(event) => setDraft({ ...draft, provider: event.target.value })} placeholder="Hulu" />
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Type</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.type} onChange={(event) => setDraft({ ...draft, type: event.target.value as StreamingTitleType })}>
                  <option value="movie">Movie</option>
                  <option value="show">Show</option>
                </select>
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Year</span>
                <Input type="number" value={draft.year} onChange={(event) => setDraft({ ...draft, year: event.target.value })} />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Status</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as StreamingTitleStatus })}>
                  <option value="watchlist">Watchlist</option>
                  <option value="in_progress">In progress</option>
                  <option value="watched">Watched</option>
                  <option value="dropped">Dropped</option>
                </select>
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Priority</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.priority} onChange={(event) => setDraft({ ...draft, priority: event.target.value as StreamingTitlePriority })}>
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Genres</span>
                <Input value={draft.genres} onChange={(event) => setDraft({ ...draft, genres: event.target.value })} placeholder="Drama, Comedy" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">External rating</span>
                <Input value={draft.externalRating} onChange={(event) => setDraft({ ...draft, externalRating: event.target.value })} placeholder="8.4" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Your rating</span>
                <Input type="number" step="0.5" min="0" max="10" value={draft.userRating} onChange={(event) => setDraft({ ...draft, userRating: event.target.value })} placeholder="8" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Reaction</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.liked} onChange={(event) => setDraft({ ...draft, liked: event.target.value as StreamingDraft["liked"] })}>
                  <option value="neutral">No signal yet</option>
                  <option value="liked">Liked</option>
                  <option value="disliked">Disliked</option>
                </select>
              </label>
            </div>

            {draft.type === "show" ? (
              <div className="space-y-4 rounded-2xl border border-border bg-background p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium">Show progress</p>
                    <p className="text-sm text-muted-foreground">This drives the Continue Watching lane.</p>
                  </div>
                  <Badge variant="outline" className="border-border bg-background text-muted-foreground">
                    {draft.status === "in_progress" ? "Active" : "Saved"}
                  </Badge>
                </div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Seasons watched</span>
                    <Input type="number" value={draft.seasonsWatched} onChange={(event) => setDraft({ ...draft, seasonsWatched: event.target.value })} />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Current season</span>
                    <Input type="number" value={draft.currentSeason} onChange={(event) => setDraft({ ...draft, currentSeason: event.target.value })} />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Current episode</span>
                    <Input type="number" value={draft.currentEpisode} onChange={(event) => setDraft({ ...draft, currentEpisode: event.target.value })} />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Last watched</span>
                    <Input type="date" value={draft.lastWatchedAt} onChange={(event) => setDraft({ ...draft, lastWatchedAt: event.target.value })} />
                  </label>
                </div>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Progress notes</span>
                  <Textarea value={draft.progressNotes} onChange={(event) => setDraft({ ...draft, progressNotes: event.target.value })} placeholder="What episode you reached, whether it is worth continuing, or anything you want to remember." />
                </label>
              </div>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Last watched</span>
                  <Input type="date" value={draft.lastWatchedAt} onChange={(event) => setDraft({ ...draft, lastWatchedAt: event.target.value })} />
                </label>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Watch notes</span>
                  <Input value={draft.progressNotes} onChange={(event) => setDraft({ ...draft, progressNotes: event.target.value })} placeholder="Paused halfway, good group watch, or skip for now." />
                </label>
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Watched date</span>
                <Input type="date" value={draft.dateWatched} onChange={(event) => setDraft({ ...draft, dateWatched: event.target.value })} />
              </label>
              <label className="flex items-center justify-between rounded-2xl border border-border bg-background px-4 py-3 text-sm">
                <span className="font-medium">Mark as rewatch</span>
                <input type="checkbox" checked={draft.rewatch} onChange={(event) => setDraft({ ...draft, rewatch: event.target.checked })} />
              </label>
            </div>

            <label className="space-y-2 text-sm">
              <span className="font-medium">Notes</span>
              <Textarea value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} placeholder="Why you saved it, what mood it fits, or context you want to keep with the title." />
            </label>

            <div className="flex flex-wrap gap-3">
              <Button onClick={() => void saveTitle()} disabled={saving}>{saving ? "Saving..." : draft.id ? "Update title" : "Save title"}</Button>
              <Button variant="outline" onClick={() => setDraft(createDraft())} disabled={saving}>{draft.id ? "Cancel editing" : "Clear form"}</Button>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Continue watching</CardTitle>
            <CardDescription>Keep active titles within reach so resuming a show or finishing a movie takes one click instead of a full search.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {continueWatching.length === 0 ? (
              <EmptyState title="Nothing in progress" detail={hasActiveFilters ? "No in-progress titles match the current filters." : "Move a title into progress and it will appear here with quick update controls."} />
            ) : continueWatching.map((title) => (
              <div key={title.id} className="rounded-2xl border border-border bg-background p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold">{title.title}</h3>
                      <StatusBadge status={title.status} />
                      <Badge variant="outline" className="border-border bg-background text-muted-foreground">
                        {formatTitleType(title.type)}
                      </Badge>
                    </div>
                    <div className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
                      <span>{formatProgressSummary(title)}</span>
                      <span>{title.provider || "No platform set"}</span>
                      <span>Last watched: {formatDate(title.watchProgress.lastWatchedAt)}</span>
                      <span>{title.rewatch ? "Rewatch" : "First pass"}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">{formatProgressDetail(title)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => void (title.type === "show" ? advanceEpisode(title) : logSession(title))} disabled={saving}>
                      {title.type === "show" ? "Next episode" : "Log session"}
                    </Button>
                    <Button variant="outline" onClick={() => setDraft(createDraft(title))} disabled={saving}>Edit</Button>
                    <Button variant="outline" onClick={() => void updateStatus(title, "watched")} disabled={saving}>Mark watched</Button>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Saved library</CardTitle>
            <CardDescription>Search and filter the library here. These controls also shape Continue Watching, Watched History, and Dropped below.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
              <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, genre, notes, or platform" />
              <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as "all" | StreamingTitleStatus)}>
                <option value="all">All statuses</option>
                <option value="watchlist">Watchlist</option>
                <option value="in_progress">In progress</option>
                <option value="watched">Watched</option>
                <option value="dropped">Dropped</option>
              </select>
              <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value as "all" | StreamingTitleType)}>
                <option value="all">All types</option>
                <option value="movie">Movies</option>
                <option value="show">Shows</option>
              </select>
              <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={providerFilter} onChange={(event) => setProviderFilter(event.target.value)}>
                <option value="all">All platforms</option>
                {providerOptions.map((provider) => (
                  <option key={provider} value={provider}>
                    {provider}
                  </option>
                ))}
              </select>
              <select className="h-10 rounded-md border border-input bg-background px-3 text-sm" value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)}>
                <option value="recent">Recent activity</option>
                <option value="title">Title</option>
                <option value="year">Year</option>
                <option value="priority">Priority</option>
                <option value="rating">Your rating</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-background px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
                <span>Showing {filteredSavedTitles.length} of {allTitles.length} saved titles</span>
                <span>{watchlist.length} in watchlist</span>
                <span>{watchedHistory.length} watched</span>
                <span>{continueWatching.length} active</span>
              </div>
              {hasActiveFilters ? (
                <Button variant="outline" onClick={resetFilters} disabled={saving}>
                  Clear filters
                </Button>
              ) : null}
            </div>

            {allTitles.length === 0 ? (
              <EmptyState title="No titles saved yet" detail="Add a movie or show manually, or save something from recommendations, discover, or upcoming releases." />
            ) : watchlist.length > 0 ? (
              <div className="space-y-3">
                {watchlist.map((title) => (
                  <div key={title.id} className="rounded-2xl border border-border bg-background p-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-semibold">{title.title}</h3>
                          <StatusBadge status={title.status} />
                          <StatusBadge status={title.priority} />
                          <Badge variant="outline" className="border-border bg-background text-muted-foreground">
                            {formatTitleType(title.type)}
                          </Badge>
                        </div>
                        <div className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
                          <span>{title.year}</span>
                          <span>{title.provider || "No platform set"}</span>
                          <span>{title.genres.join(", ") || "No genres yet"}</span>
                          <span>{title.externalRating ? `External ${title.externalRating}` : "No external rating"}</span>
                          <span>{title.userRating > 0 ? `Your rating ${title.userRating}/10` : "No personal rating yet"}</span>
                          <span>Added {formatDate(title.dateAdded)}</span>
                        </div>
                        {title.notes ? <p className="text-sm text-muted-foreground">{title.notes}</p> : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button variant="outline" onClick={() => void updateStatus(title, "in_progress")} disabled={saving}>Start watching</Button>
                        <Button variant="outline" onClick={() => void updateStatus(title, "watched")} disabled={saving}>Mark watched</Button>
                        <Button variant="outline" onClick={() => setDraft(createDraft(title))} disabled={saving}>Edit</Button>
                        <Button variant="destructive" onClick={() => void deleteTitle(title.id)} disabled={saving}>Remove</Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title={hasActiveFilters ? "No watchlist matches" : "Watchlist is clear"} detail={hasActiveFilters ? "Try broadening the filters to see more saved titles." : "Titles saved for later will show up here until you start or finish them."} />
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Recommendation preferences</CardTitle>
            <CardDescription>Tell Jarbis which genres, platforms, and title types you usually want more of.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-2xl border border-border bg-background px-4 py-3 text-sm text-muted-foreground">
              Using {historySignalCount} liked or well-rated titles and {preferenceSignalCount} saved preference signals.
            </div>
            <label className="space-y-2 text-sm">
              <span className="font-medium">Favorite genres</span>
              <Input value={preferenceDraft.favoriteGenres} onChange={(event) => setPreferenceDraft({ ...preferenceDraft, favoriteGenres: event.target.value })} placeholder="Sci-Fi, Comedy, Mystery" />
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">Preferred platforms</span>
              <Input value={preferenceDraft.preferredProviders} onChange={(event) => setPreferenceDraft({ ...preferenceDraft, preferredProviders: event.target.value })} placeholder="Netflix, Hulu, Max" />
            </label>
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Minimum year</span>
                <Input type="number" value={preferenceDraft.minimumYear} onChange={(event) => setPreferenceDraft({ ...preferenceDraft, minimumYear: event.target.value })} />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Minimum rating</span>
                <Input type="number" step="0.5" min="0" max="10" value={preferenceDraft.minimumRating} onChange={(event) => setPreferenceDraft({ ...preferenceDraft, minimumRating: event.target.value })} />
              </label>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {[
                { value: "movie" as const, label: "Movies" },
                { value: "show" as const, label: "Shows" },
              ].map((item) => (
                <label key={item.value} className="flex items-center justify-between rounded-2xl border border-border bg-background px-4 py-3 text-sm">
                  <span className="font-medium">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={preferenceDraft.preferredTypes.includes(item.value)}
                    onChange={(event) =>
                      setPreferenceDraft((current) => ({
                        ...current,
                        preferredTypes: event.target.checked
                          ? [...current.preferredTypes, item.value]
                          : current.preferredTypes.filter((value) => value !== item.value),
                      }))
                    }
                  />
                </label>
              ))}
            </div>
            <Button onClick={() => void savePreferences()} disabled={saving}>{saving ? "Saving..." : "Save preferences"}</Button>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Recommended for you</CardTitle>
            <CardDescription>These picks are based on the titles you liked, the ratings you saved, and the genres and platforms you prefer.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-2xl border border-border bg-background px-4 py-3 text-sm text-muted-foreground">
              Signals in play: {historySignalCount} from your library, {dashboard.data.preferences.favoriteGenres.length} favorite genres, and {dashboard.data.preferences.preferredProviders.length} preferred platforms.
            </div>
            {dashboard.recommendations.length === 0 ? (
              <EmptyState title="Recommendations need a little more signal" detail="Rate or like a few watched titles, or add favorite genres and platforms, and Jarbis will start surfacing stronger picks." />
            ) : dashboard.recommendations.map((item) => {
              const tone = getRecommendationTone(item.matchScore);
              return (
                <div key={item.id} className="rounded-2xl border border-border bg-background p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold">{item.title}</h3>
                        <Badge variant="outline" className="border-border bg-background text-muted-foreground">
                          {formatTitleType(item.type)}
                        </Badge>
                        <Badge variant="outline" className={tone.className}>
                          {tone.label}
                        </Badge>
                      </div>
                      <div className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
                        <span>{item.year}</span>
                        <span>{item.provider}</span>
                        <span>{item.genres.join(", ")}</span>
                        <span>Match score {item.matchScore}</span>
                      </div>
                      <p className="text-sm text-muted-foreground">{item.reason}</p>
                    </div>
                    <Button variant="outline" onClick={() => void addSuggestion(item)} disabled={saving}>Add to watchlist</Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Discover</CardTitle>
            <CardDescription>Fresh titles worth browsing when you want something new without digging through every streaming app.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {dashboard.discover.length === 0 ? (
              <EmptyState title="Nothing new to suggest right now" detail="As your library and preferences grow, Jarbis can keep surfacing a more tailored discovery list." />
            ) : dashboard.discover.map((item) => (
              <div key={item.id} className="rounded-2xl border border-border bg-background p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold">{item.title}</h3>
                      <Badge variant="outline" className="border-border bg-background text-muted-foreground">
                        {formatTitleType(item.type)}
                      </Badge>
                    </div>
                    <div className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
                      <span>{item.year}</span>
                      <span>{item.provider}</span>
                      <span>{item.genres.join(", ")}</span>
                      <span>{item.externalRating ? `External ${item.externalRating}` : "No external rating"}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">{item.notes}</p>
                  </div>
                  <Button variant="outline" onClick={() => void addSuggestion(item)} disabled={saving}>Save</Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Watched history</CardTitle>
            <CardDescription>Keep a clean record of what you finished, how it landed, and what should influence future picks.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {watchedHistory.length === 0 ? (
              <EmptyState title="No watched history yet" detail={hasActiveFilters ? "No watched titles match the current filters." : "Mark a title watched to build history, ratings, and better recommendation signals."} />
            ) : watchedHistory.map((title) => (
              <div key={title.id} className="rounded-2xl border border-border bg-background p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold">{title.title}</h3>
                      <StatusBadge status={title.status} />
                      <Badge variant="outline" className="border-border bg-background text-muted-foreground">
                        {formatTitleType(title.type)}
                      </Badge>
                    </div>
                    <div className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
                      <span>Watched {formatDate(title.dateWatched)}</span>
                      <span>{title.provider || "No platform set"}</span>
                      <span>{title.userRating > 0 ? `Rated ${title.userRating}/10` : "No rating saved"}</span>
                      <span>{formatReaction(title.liked)}</span>
                      <span>{title.type === "show" ? formatProgressSummary(title) : "Movie"}</span>
                      <span>{title.rewatch ? "Marked for rewatch" : "No rewatch flag"}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">{title.notes || formatProgressDetail(title)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="outline" onClick={() => void startRewatch(title)} disabled={saving}>Watch again</Button>
                    <Button variant="outline" onClick={() => setDraft(createDraft(title))} disabled={saving}>Edit</Button>
                    <Button variant="outline" onClick={() => void updateStatus(title, "watchlist")} disabled={saving}>Move to watchlist</Button>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card className="rounded-3xl border-border bg-card/90">
            <CardHeader>
              <CardTitle className="text-xl">Upcoming releases</CardTitle>
              <CardDescription>Keep an eye on upcoming titles that might be worth saving before they drop.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {dashboard.releases.length === 0 ? (
                <EmptyState title="No release notes yet" detail="Upcoming releases will appear here as you add richer streaming data sources." />
              ) : dashboard.releases.map((item) => (
                <div key={item.id} className="rounded-2xl border border-border bg-background p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold">{item.title}</h3>
                        <Badge variant="outline" className="border-border bg-background text-muted-foreground">
                          {formatTitleType(item.type)}
                        </Badge>
                      </div>
                      <div className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
                        <span>{item.provider}</span>
                        <span>Release {formatDate(item.releaseDate)}</span>
                        <span>{item.genres.join(", ")}</span>
                        <span>{item.year}</span>
                      </div>
                      <p className="text-sm text-muted-foreground">{item.notes}</p>
                    </div>
                    <Button variant="outline" onClick={() => void addSuggestion(item)} disabled={saving}>Save</Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-border bg-card/90">
            <CardHeader>
              <CardTitle className="text-xl">Streaming sources</CardTitle>
              <CardDescription>These are the sources Jarbis can grow into for metadata, availability, ratings, and release updates.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {dashboard.providers.map((provider) => (
                <div key={provider.key} className="rounded-2xl border border-border bg-background p-4">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-semibold">{provider.label}</h3>
                      <StatusBadge status={provider.status} />
                    </div>
                    <p className="text-sm text-muted-foreground">{provider.detail}</p>
                    <p className="text-xs text-muted-foreground">Capabilities: {provider.capabilities.join(", ")}</p>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {dropped.length > 0 ? (
            <Card className="rounded-3xl border-border bg-card/90">
              <CardHeader>
                <CardTitle className="text-xl">Dropped</CardTitle>
                <CardDescription>Titles you decided not to continue stay accessible without cluttering the active list.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {dropped.map((title) => (
                  <div key={title.id} className="rounded-2xl border border-border bg-background p-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-semibold">{title.title}</h3>
                          <StatusBadge status={title.status} />
                          <Badge variant="outline" className="border-border bg-background text-muted-foreground">
                            {formatTitleType(title.type)}
                          </Badge>
                        </div>
                        <p className="text-sm text-muted-foreground">{title.notes || "No notes saved."}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button variant="outline" onClick={() => void updateStatus(title, "watchlist")} disabled={saving}>Restore</Button>
                        <Button variant="destructive" onClick={() => void deleteTitle(title.id)} disabled={saving}>Remove</Button>
                      </div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}
        </div>
      </section>
    </div>
  );
}
