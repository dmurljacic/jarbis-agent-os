import { StreamingPageClient } from "@/components/streaming/streaming-page-client";
import { getStreamingDashboard } from "@/lib/server/streaming";

export default async function StreamingPage() {
  const dashboard = await getStreamingDashboard();
  return <StreamingPageClient initialDashboard={dashboard} />;
}
export const dynamic = "force-dynamic";
