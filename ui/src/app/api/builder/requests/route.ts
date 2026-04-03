import { NextRequest, NextResponse } from "next/server";
import { BuilderRequestServiceError, createBuildRequest, listBuildRequests } from "@/lib/server/builder-requests";
import { validateBuilderCreateRequestInput } from "@/lib/server/validators";

export async function GET() {
  try {
    return NextResponse.json(await listBuildRequests());
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not list build requests.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Build request payload must be valid JSON." }, { status: 400 });
  }

  const result = validateBuilderCreateRequestInput(body);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  try {
    const created = await createBuildRequest(result.value);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    if (error instanceof BuilderRequestServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    const message = error instanceof Error ? error.message : "Could not create build request.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
