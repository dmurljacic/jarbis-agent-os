import { NextRequest, NextResponse } from "next/server";
import { deleteGroceryItem, updateGroceryItem } from "@/lib/server/store";
import { validateGroceryInput } from "@/lib/server/validators";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = (await request.json()) as Record<string, unknown>;

  if ("checked" in body && typeof body.checked === "boolean" && !("name" in body)) {
    const item = await updateGroceryItem(id, { checked: body.checked });

    if (!item) {
      return NextResponse.json({ error: "Grocery item not found" }, { status: 404 });
    }

    return NextResponse.json(item);
  }

  const result = validateGroceryInput(body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const item = await updateGroceryItem(id, result.value);

  if (!item) {
    return NextResponse.json({ error: "Grocery item not found" }, { status: 404 });
  }

  return NextResponse.json(item);
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await deleteGroceryItem(id);
  return NextResponse.json({ success: true });
}
