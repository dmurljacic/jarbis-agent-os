import { NextRequest, NextResponse } from "next/server";
import { queueDueTaskPushProcessing } from "@/lib/server/push";
import { deleteTask, updateTask } from "@/lib/server/store";
import { validateTaskInput } from "@/lib/server/validators";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await request.json();
  const result = validateTaskInput(body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const task = await updateTask(id, result.value);

  if (!task) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 });
  }

  queueDueTaskPushProcessing();
  return NextResponse.json(task);
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await deleteTask(id);
  queueDueTaskPushProcessing();
  return NextResponse.json({ success: true });
}
