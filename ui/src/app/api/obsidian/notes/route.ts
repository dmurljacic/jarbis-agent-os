import { NextRequest, NextResponse } from "next/server";
import { listObsidianNotes, ObsidianServiceError, searchObsidianNotes } from "@/lib/server/obsidian";

function asFolderKey(value: string | null) {
  return value === "system"
    || value === "builds"
    || value === "knowledge"
    || value === "finance"
    || value === "home"
    || value === "groceries"
    || value === "travel"
    || value === "health"
    || value === "ideas"
    ? value
    : undefined;
}

export async function GET(request: NextRequest) {
  const search = request.nextUrl.searchParams.get("search")?.trim() || "";
  const limit = Number.parseInt(request.nextUrl.searchParams.get("limit") || "50", 10);
  const folderKey = asFolderKey(request.nextUrl.searchParams.get("folder"));

  try {
    if (search) {
      return NextResponse.json(await searchObsidianNotes(search, {
        limit: Number.isFinite(limit) ? limit : 50,
        folderKey,
      }));
    }

    return NextResponse.json(await listObsidianNotes({
      limit: Number.isFinite(limit) ? limit : 50,
      folderKey,
    }));
  } catch (error) {
    if (error instanceof ObsidianServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    const message = error instanceof Error ? error.message : "Could not load Obsidian notes.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
