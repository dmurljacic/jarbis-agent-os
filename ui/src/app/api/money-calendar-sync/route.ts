import { NextResponse } from "next/server";
import { getMoneyCalendarDashboard, runYnabCalendarSync } from "@/lib/server/money-calendar";

export async function GET() {
  return NextResponse.json(await getMoneyCalendarDashboard());
}

export async function POST() {
  const result = await runYnabCalendarSync();

  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error || "YNAB calendar sync failed.",
        dashboard: result.dashboard,
      },
      { status: 500 },
    );
  }

  return NextResponse.json(result.dashboard);
}
