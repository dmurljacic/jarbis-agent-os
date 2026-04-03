import { NextRequest, NextResponse } from "next/server";
import { BuilderObsidianExportError, exportStoredBuilderPlanToObsidian } from "@/lib/server/builder-obsidian";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  try {
    return NextResponse.json(await exportStoredBuilderPlanToObsidian(id));
  } catch (error) {
    if (error instanceof BuilderObsidianExportError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    const message = error instanceof Error ? error.message : "Could not export the Builder plan to Obsidian.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
