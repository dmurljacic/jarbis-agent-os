import { MoneyPageClient } from "@/components/money/money-page-client";
import { listRecentAgentEngineDecisions } from "@/lib/server/agent-memory";
import { getMoneyCalendarDashboard } from "@/lib/server/money-calendar";
import { getNetWorthDashboard } from "@/lib/server/net-worth";
import { listMoneyEvents } from "@/lib/server/store";

export default async function MoneyPage() {
  const [events, moneyCalendar, netWorth, recentAgentDecisions] = await Promise.all([
    listMoneyEvents(),
    getMoneyCalendarDashboard(),
    getNetWorthDashboard(),
    listRecentAgentEngineDecisions({ moduleKey: "money", limit: 4 }),
  ]);
  return (
    <MoneyPageClient
      initialEvents={events}
      initialCalendar={moneyCalendar}
      initialNetWorth={netWorth}
      recentAgentDecisions={recentAgentDecisions}
    />
  );
}
export const dynamic = "force-dynamic";
