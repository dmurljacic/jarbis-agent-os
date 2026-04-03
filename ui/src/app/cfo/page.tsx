import { CFOPageClient } from "@/components/cfo/cfo-page-client";
import { getCFOData } from "@/lib/server/cfo";
import { getCFOSyncFoundation } from "@/lib/server/cfo-sync";

export default async function CFOPage() {
  const data = await getCFOData();
  const syncFoundation = await getCFOSyncFoundation(data);
  return <CFOPageClient initialData={data} initialSyncFoundation={syncFoundation} />;
}
export const dynamic = "force-dynamic";
