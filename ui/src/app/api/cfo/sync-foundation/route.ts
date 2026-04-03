import { NextResponse } from "next/server";
import { getCFOData } from "@/lib/server/cfo";
import { getCFOSyncFoundation } from "@/lib/server/cfo-sync";

export async function GET() {
  const data = await getCFOData();
  return NextResponse.json(await getCFOSyncFoundation(data));
}
