import { NextRequest, NextResponse } from "next/server";
import { queueDueTaskPushProcessing } from "@/lib/server/push";
import { createTask, listTasks, saveTasks } from "@/lib/server/store";
import { validateTaskCollection, validateTaskInput } from "@/lib/server/validators";

export async function GET() {
  queueDueTaskPushProcessing();
  return NextResponse.json(await listTasks());
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const result = validateTaskInput(body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const task = await createTask(result.value);
  queueDueTaskPushProcessing();
  return NextResponse.json(task);
}

export async function PUT(request: NextRequest) {
  const body = await request.json();
  const result = validateTaskCollection(body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const saved = await saveTasks(result.value);
  queueDueTaskPushProcessing();
  return NextResponse.json(saved);
}
