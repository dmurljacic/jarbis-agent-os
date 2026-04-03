import { NextRequest, NextResponse } from "next/server";
import { createCalendarEvent, getCalendarViewData } from "@/lib/server/calendar";
import type { CalendarFilterSource, CalendarRecurringRule } from "@/lib/types";

export async function GET(request: NextRequest) {
  const from = request.nextUrl.searchParams.get("from") || undefined;
  const to = request.nextUrl.searchParams.get("to") || undefined;
  const visibleCalendarIdsParam = request.nextUrl.searchParams.get("visibleCalendarIds");
  const visibleSourcesParam = request.nextUrl.searchParams.get("visibleSources");
  const visibleCalendarIds = visibleCalendarIdsParam === null
    ? undefined
    : [...new Set(visibleCalendarIdsParam.split(",").map((value) => value.trim()).filter(Boolean))];
  const visibleSources = visibleSourcesParam === null
    ? undefined
    : [...new Set(visibleSourcesParam.split(",").map((value) => value.trim()).filter(Boolean))] as CalendarFilterSource[];
  return NextResponse.json(await getCalendarViewData({ from, to, visibleCalendarIds, visibleSources }));
}

export async function POST(request: NextRequest) {
  const body = await request.json() as {
    calendarId?: string;
    title?: string;
    start?: string;
    end?: string;
    allDay?: boolean;
    description?: string;
    location?: string;
    sourceModule?: "meal_plan" | "meal_prep" | "task" | "money" | "assistant" | "calendar";
    linkedItemId?: string;
    recurrenceRule?: CalendarRecurringRule;
  };

  if (!body.title?.trim()) {
    return NextResponse.json({ error: "Event title is required." }, { status: 400 });
  }

  if (!body.start?.trim()) {
    return NextResponse.json({ error: "Event start is required." }, { status: 400 });
  }

  const end = body.end?.trim() || body.start.trim();

  try {
    const created = await createCalendarEvent({
      calendarId: body.calendarId === "auto" ? "" : (body.calendarId || ""),
      title: body.title.trim(),
      start: body.start.trim(),
      end,
      allDay: Boolean(body.allDay),
      description: body.description || "",
      location: body.location || "",
      sourceModule: body.sourceModule || "assistant",
      linkedItemId: body.linkedItemId,
      recurrenceRule: body.recurrenceRule,
    });

    return NextResponse.json(created);
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to create calendar event." }, { status: 400 });
  }
}
