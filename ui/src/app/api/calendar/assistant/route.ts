import { NextRequest, NextResponse } from "next/server";
import { createCalendarEvent, parseAssistantCalendarAction } from "@/lib/server/calendar";

export async function POST(request: NextRequest) {
  const body = await request.json() as { prompt?: string; selectedDate?: string };
  const prompt = body.prompt?.trim() || "";

  if (!prompt) {
    return NextResponse.json({ error: "Prompt is required." }, { status: 400 });
  }

  try {
    const action = await parseAssistantCalendarAction(prompt, body.selectedDate);
    const created = await createCalendarEvent({
      calendarId: action.calendarId === "auto" ? "" : action.calendarId,
      title: action.title,
      start: action.start,
      end: action.end || action.start,
      allDay: Boolean(action.allDay),
      description: action.description || "",
      location: action.location || "",
      sourceModule: action.sourceModule || "assistant",
      recurrenceRule: action.recurrenceRule,
    });

    return NextResponse.json({
      action,
      ...created,
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Assistant event creation failed." }, { status: 400 });
  }
}
