import { NextRequest, NextResponse } from "next/server";
import { deleteMoneyEvent, updateMoneyEvent } from "@/lib/server/store";
import { validateMoneyEventInput } from "@/lib/server/validators";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await request.json();
  const result = validateMoneyEventInput(body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const event = await updateMoneyEvent(id, result.value);

  if (!event) {
    return NextResponse.json({ error: "Money event not found" }, { status: 404 });
  }

  return NextResponse.json(event);
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await deleteMoneyEvent(id);
  return NextResponse.json({ success: true });
}
