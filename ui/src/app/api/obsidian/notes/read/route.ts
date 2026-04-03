import { NextRequest, NextResponse } from "next/server";
import { ObsidianServiceError, readObsidianNote } from "@/lib/server/obsidian";

export async function GET(request: NextRequest) {
  const path = request.nextUrl.searchParams.get("path")?.trim() || "";

  try {
    return NextResponse.json(await readObsidianNote(path));
  } catch (error) {
    if (error instanceof ObsidianServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    const message = error instanceof Error ? error.message : "Could not read the Obsidian note.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
