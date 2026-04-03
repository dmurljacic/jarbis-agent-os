import { NextRequest, NextResponse } from "next/server";
import { getNetWorthDashboard, saveNetWorthAccounts } from "@/lib/server/net-worth";
import { validateNetWorthAccountsInput } from "@/lib/server/validators";

export async function GET() {
  return NextResponse.json(await getNetWorthDashboard());
}

export async function PUT(request: NextRequest) {
  const body = await request.json();
  const result = validateNetWorthAccountsInput(body);

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json(await saveNetWorthAccounts(result.value));
}
