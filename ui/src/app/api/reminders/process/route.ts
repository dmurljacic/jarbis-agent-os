import { NextRequest, NextResponse } from "next/server";
import { processDueTaskPushReminders } from "@/lib/server/push";

export const runtime = "nodejs";

function isAuthorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET?.trim() || process.env.REMINDER_CRON_SECRET?.trim();
  const vercelCron = request.headers.get("x-vercel-cron");
  if (!secret) {
    return process.env.NODE_ENV !== "production" || Boolean(vercelCron);
  }

  const authHeader = request.headers.get("authorization") || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : "";
  const querySecret = request.nextUrl.searchParams.get("secret") || "";

  return bearer === secret || querySecret === secret;
}

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized reminder processor request." }, { status: 401 });
  }

  const dryRun = request.nextUrl.searchParams.get("dryRun") === "true";
  const summary = await processDueTaskPushReminders({ dryRun });
  return NextResponse.json(summary, { status: summary.ok ? 200 : 500 });
}

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized reminder processor request." }, { status: 401 });
  }

  let dryRun = false;
  try {
    const body = await request.json();
    dryRun = Boolean(body?.dryRun);
  } catch {
    dryRun = false;
  }

  const summary = await processDueTaskPushReminders({ dryRun });
  return NextResponse.json(summary, { status: summary.ok ? 200 : 500 });
}
