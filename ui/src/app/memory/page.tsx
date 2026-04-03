import { ObsidianMemoryPageClient } from "@/components/memory/obsidian-memory-page-client";
import { listObsidianNotes, readObsidianNote } from "@/lib/server/obsidian";

export default async function MemoryPage() {
  let initialItems: Array<{
    title: string;
    relativePath: string;
    folder: string;
    preview: string;
    updatedAt: string;
    metadata: Record<string, string | boolean>;
  }> = [];
  let initialNote = null;
  let initialError = "";

  try {
    const initialNotes = await listObsidianNotes({ limit: 100 });
    initialItems = initialNotes.map((item) => ({
      title: item.title,
      relativePath: item.relativePath,
      folder: item.folder,
      preview: item.snippet,
      updatedAt: item.updatedAt,
      metadata: item.metadata,
    }));
    initialNote = initialNotes[0] ? await readObsidianNote(initialNotes[0].relativePath) : null;
  } catch (error) {
    initialError = error instanceof Error ? error.message : "Could not load Obsidian memory.";
  }

  return (
    <ObsidianMemoryPageClient
      initialItems={initialItems}
      initialNote={initialNote}
      initialError={initialError}
    />
  );
}

export const dynamic = "force-dynamic";
