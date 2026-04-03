import { NextRequest, NextResponse } from "next/server";
import { deleteCalendarFilterPreset, saveCalendarFilterPreset } from "@/lib/server/calendar";
import type { CalendarFilterSource } from "@/lib/types";

export async function POST(request: NextRequest) {
  const body = await request.json() as {
    name?: string;
    visibleCalendarIds?: string[];
    visibleSources?: CalendarFilterSource[];
  };

  if (!body.name?.trim()) {
    return NextResponse.json({ error: "Preset name is required." }, { status: 400 });
  }

  if (!Array.isArray(body.visibleCalendarIds) || !Array.isArray(body.visibleSources)) {
    return NextResponse.json({ error: "visibleCalendarIds and visibleSources must be arrays." }, { status: 400 });
  }

  const presets = await saveCalendarFilterPreset(
    body.name.trim(),
    [...new Set(body.visibleCalendarIds.map((value) => value.trim()).filter(Boolean))],
    [...new Set(body.visibleSources.map((value) => value.trim()).filter(Boolean))] as CalendarFilterSource[],
  );

  return NextResponse.json({ presets });
}

export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id")?.trim() || "";

  if (!id) {
    return NextResponse.json({ error: "Preset id is required." }, { status: 400 });
  }

  const presets = await deleteCalendarFilterPreset(id);
  return NextResponse.json({ presets });
}
