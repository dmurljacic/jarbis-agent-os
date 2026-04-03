import { NextRequest, NextResponse } from "next/server";
import { createGroceryItem, listGroceryItems } from "@/lib/server/store";
import { validateGroceryInput } from "@/lib/server/validators";

export async function GET() {
  return NextResponse.json(await listGroceryItems());
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const result = validateGroceryInput(body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const item = await createGroceryItem(result.value);
  return NextResponse.json(item);
}
