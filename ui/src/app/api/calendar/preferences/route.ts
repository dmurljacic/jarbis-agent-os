import { NextRequest, NextResponse } from "next/server";
import { saveCalendarFilterPreferences } from "@/lib/server/calendar";
import type { CalendarFilterSource } from "@/lib/types";

export async function PUT(request: NextRequest) {
  const body = await request.json() as { visibleCalendarIds?: string[]; visibleSources?: CalendarFilterSource[] };

  if (!Array.isArray(body.visibleCalendarIds)) {
    return NextResponse.json({ error: "visibleCalendarIds must be an array." }, { status: 400 });
  }

  if (!Array.isArray(body.visibleSources)) {
    return NextResponse.json({ error: "visibleSources must be an array." }, { status: 400 });
  }

  const result = await saveCalendarFilterPreferences(
    [...new Set(body.visibleCalendarIds.map((value) => value.trim()).filter(Boolean))],
    [...new Set(body.visibleSources.map((value) => value.trim()).filter(Boolean))] as CalendarFilterSource[],
  );
  return NextResponse.json(result);
}
