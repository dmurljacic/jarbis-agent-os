"use client";

import { useState } from "react";
import { RefreshCw, Search } from "lucide-react";
import { EmptyState } from "@/components/app/empty-state";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { PageHeader } from "@/components/app/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api";
import type { ObsidianNoteDetail, ObsidianNoteSearchResult, ObsidianNoteSummary } from "@/lib/types";

type MemoryListItem = {
  title: string;
  relativePath: string;
  folder: string;
  preview: string;
  updatedAt: string;
  metadata: Record<string, string | boolean>;
};

function normalizeListItems(items: Array<ObsidianNoteSummary | ObsidianNoteSearchResult>): MemoryListItem[] {
  return items.map((item) => ({
    title: item.title,
    relativePath: item.relativePath,
    folder: item.folder,
    preview: "matchedSnippet" in item ? item.matchedSnippet : item.snippet,
    updatedAt: item.updatedAt,
    metadata: item.metadata,
  }));
}

function formatDateTime(value: string) {
  return value
    ? new Date(value).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "Unknown";
}

export function ObsidianMemoryPageClient({
  initialItems,
  initialNote,
  initialError = "",
}: {
  initialItems: MemoryListItem[];
  initialNote: ObsidianNoteDetail | null;
  initialError?: string;
}) {
  const [items, setItems] = useState(initialItems);
  const [selectedPath, setSelectedPath] = useState(initialNote?.relativePath || initialItems[0]?.relativePath || "");
  const [selectedNote, setSelectedNote] = useState<ObsidianNoteDetail | null>(initialNote);
  const [search, setSearch] = useState("");
  const [folder, setFolder] = useState("all");
  const [loadingList, setLoadingList] = useState(false);
  const [loadingNote, setLoadingNote] = useState(false);
  const [feedback, setFeedback] = useState(initialError);
  const [feedbackTone, setFeedbackTone] = useState<"error" | "neutral">(
    initialError ? "error" : "neutral",
  );

  async function loadNote(path: string) {
    if (!path) {
      setSelectedNote(null);
      return;
    }

    setLoadingNote(true);

    try {
      const note = await apiFetch<ObsidianNoteDetail>(`/api/obsidian/notes/read?path=${encodeURIComponent(path)}`);
      setSelectedNote(note);
      setSelectedPath(path);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not read the selected Obsidian note.");
      setFeedbackTone("error");
      setSelectedNote(null);
    } finally {
      setLoadingNote(false);
    }
  }

  async function refreshList() {
    setLoadingList(true);

    try {
      const params = new URLSearchParams();
      params.set("limit", "100");
      if (search.trim()) {
        params.set("search", search.trim());
      }
      if (folder !== "all") {
        params.set("folder", folder);
      }

      const result = await apiFetch<Array<ObsidianNoteSummary | ObsidianNoteSearchResult>>(
        `/api/obsidian/notes?${params.toString()}`,
      );
      const nextItems = normalizeListItems(result);
      setItems(nextItems);
      setFeedback("");
      if (nextItems.length === 0) {
        setSelectedPath("");
        setSelectedNote(null);
      } else if (!nextItems.some((item) => item.relativePath === selectedPath)) {
        await loadNote(nextItems[0].relativePath);
      }
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not load Obsidian notes.");
      setFeedbackTone("error");
    } finally {
      setLoadingList(false);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Knowledge Layer"
        title="Obsidian Memory"
        description="Browse, search, and read Jarbis-managed markdown notes from your local Obsidian vault."
        actions={(
          <Button type="button" variant="outline" className="rounded-2xl" onClick={refreshList} disabled={loadingList}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loadingList ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        )}
      />

      {feedback ? <FeedbackMessage tone={feedbackTone} message={feedback} /> : null}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <Card className="rounded-3xl border-border/70 bg-card/90">
          <CardHeader className="space-y-4">
            <div>
              <CardTitle>Notes</CardTitle>
              <CardDescription>Search the Jarbis vault root without a separate indexer.</CardDescription>
            </div>
            <div className="flex flex-col gap-3">
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search receipt ingestion, YNAB, calendar sync..."
              />
              <div className="flex flex-wrap gap-3">
                <select
                  value={folder}
                  onChange={(event) => setFolder(event.target.value)}
                  className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <option value="all">All folders</option>
                  <option value="builds">Builds</option>
                  <option value="knowledge">Knowledge</option>
                  <option value="finance">Finance</option>
                  <option value="home">Home</option>
                  <option value="groceries">Groceries</option>
                  <option value="travel">Travel</option>
                  <option value="ideas">Ideas</option>
                  <option value="system">System</option>
                  <option value="health">Health</option>
                </select>
                <Button type="button" className="rounded-2xl" onClick={refreshList} disabled={loadingList}>
                  <Search className="mr-2 h-4 w-4" />
                  {loadingList ? "Searching..." : search.trim() ? "Search notes" : "Load notes"}
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            {items.length === 0 ? (
              <EmptyState
                title="No Obsidian notes yet"
                detail="Export a Builder plan or point Jarbis at an existing vault root to start building markdown memory."
              />
            ) : (
              <ScrollArea className="max-h-[40rem] pr-1">
                <div className="space-y-3">
                  {items.map((item) => {
                    const active = item.relativePath === selectedPath;
                    return (
                      <button
                        key={item.relativePath}
                        type="button"
                        onClick={() => void loadNote(item.relativePath)}
                        className={`w-full rounded-2xl border px-4 py-4 text-left transition ${
                          active
                            ? "border-primary/30 bg-primary/10"
                            : "border-border bg-background hover:border-primary/20 hover:bg-muted/50"
                        }`}
                      >
                        <div className="font-medium text-foreground">{item.title}</div>
                        <div className="mt-1 text-sm leading-6 text-muted-foreground">{item.preview}</div>
                        <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                          <span>{item.folder}</span>
                          <span>{item.relativePath}</span>
                          <span>Updated {formatDateTime(item.updatedAt)}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border/70 bg-card/90">
          <CardHeader>
            <CardTitle>{selectedNote?.title || "Note Detail"}</CardTitle>
            <CardDescription>
              {selectedNote ? selectedNote.relativePath : "Select a note to inspect its frontmatter and markdown content."}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {loadingNote ? (
              <FeedbackMessage tone="neutral" message="Loading note..." />
            ) : !selectedNote ? (
              <EmptyState
                title="No note selected"
                detail="Choose a note from the list, or run a search to inspect matching Obsidian memory."
              />
            ) : (
              <>
                <div className="grid gap-3 xl:grid-cols-2">
                  {Object.entries(selectedNote.metadata).length > 0 ? (
                    Object.entries(selectedNote.metadata).map(([key, value]) => (
                      <div key={key} className="rounded-2xl border border-border bg-background/50 px-4 py-3">
                        <div className="text-xs uppercase tracking-[0.14em] text-muted-foreground">{key}</div>
                        <div className="mt-2 text-sm text-foreground">{String(value)}</div>
                      </div>
                    ))
                  ) : (
                    <div className="rounded-2xl border border-border bg-background/50 px-4 py-3 text-sm text-muted-foreground">
                      No frontmatter metadata found.
                    </div>
                  )}
                </div>
                <Textarea
                  readOnly
                  value={selectedNote.content}
                  className="min-h-[28rem] font-mono text-xs leading-6"
                />
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
