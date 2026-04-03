import { NextRequest, NextResponse } from "next/server";
import { FeatureFlagServiceError, listFeatureFlags, saveFeatureFlagUpdates } from "@/lib/server/feature-flags";
import { validateFeatureFlagUpdateRequest } from "@/lib/server/validators";

export async function GET() {
  try {
    return NextResponse.json(await listFeatureFlags());
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not list feature flags.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Feature flag payload must be valid JSON." }, { status: 400 });
  }

  const result = validateFeatureFlagUpdateRequest(body);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  try {
    return NextResponse.json(await saveFeatureFlagUpdates(result.value));
  } catch (error) {
    if (error instanceof FeatureFlagServiceError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    const message = error instanceof Error ? error.message : "Could not save feature flags.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
