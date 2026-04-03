import { NextRequest, NextResponse } from "next/server";
import { deleteStreamingTitle, updateStreamingTitle } from "@/lib/server/streaming";
import { validateStreamingTitleInput } from "@/lib/server/validators";

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await request.json();
  const result = validateStreamingTitleInput(body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  const title = await updateStreamingTitle(id, result.value);
  if (!title) {
    return NextResponse.json({ error: "Streaming title not found" }, { status: 404 });
  }

  return NextResponse.json(title);
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  await deleteStreamingTitle(id);
  return NextResponse.json({ success: true });
}
