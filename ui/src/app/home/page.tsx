import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { listRecentAgentEngineDecisions } from "@/lib/server/agent-memory";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const homeActions = [
  {
    title: "Project planning",
    detail: "Use Bob to scope project tasks, follow-ups, and next actions.",
    href: "/tasks?compose=project",
  },
  {
    title: "Calendar coordination",
    detail: "Use Pam to hold timelines, contractor visits, and review points.",
    href: "/calendar",
  },
  {
    title: "Affordability and safety",
    detail: "Powered by Oscar and Bob using Monte Carlo planning.",
    href: "/simulator",
  },
];

export default async function HomeModulePage() {
  const recentAgentDecisions = await listRecentAgentEngineDecisions({ moduleKey: "home", limit: 4 });

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Home"
        title="Home operations"
        description="Track projects, cost risk, and calendar coordination without turning the whole house into a separate system."
      />

      <section className="grid gap-4 md:grid-cols-3">
        {homeActions.map((action) => (
          <Link key={action.title} href={action.href} className="block rounded-[1.75rem] border border-border bg-card/90 p-5 transition hover:border-primary/30 hover:bg-primary/5">
            <div className="text-lg font-semibold">{action.title}</div>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{action.detail}</p>
          </Link>
        ))}
      </section>

      <Card className="rounded-[1.75rem] border-border bg-card/90">
        <CardHeader>
          <CardTitle>How Bob uses the shared engines</CardTitle>
          <CardDescription>Bob uses Monte Carlo planning for project cost safety and tradeoff timing, while Alfred picks up the follow-up work that should happen next.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm leading-6 text-muted-foreground">
          <p>Use the simulator when a house decision needs deeper tradeoff analysis. Use Tasks and Calendar when the next step is simply coordination.</p>
          <p>That keeps project timing, risk, and follow-up work inside one module instead of splitting them across separate tools.</p>
        </CardContent>
      </Card>

      <Card className="rounded-[1.75rem] border-border bg-card/90">
        <CardHeader>
          <CardTitle>Recent Bob decisions</CardTitle>
          <CardDescription>Powered by Bob using Monte Carlo planning, with Creed storing recent project-cost tradeoff summaries.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {recentAgentDecisions.length > 0 ? recentAgentDecisions.map((decision) => (
            <div key={decision.id} className="rounded-2xl border border-border bg-background px-4 py-3">
              <div className="text-sm font-medium text-foreground">{decision.summary}</div>
              <div className="mt-1 text-sm leading-6 text-muted-foreground">{decision.outputSummary}</div>
            </div>
          )) : (
            <div className="rounded-2xl border border-dashed border-border bg-background px-4 py-6 text-sm text-muted-foreground">
              No saved Bob analyses yet. The shared project-cost engine is ready; once a home project analysis runs, the latest decision note will show up here.
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export const dynamic = "force-dynamic";
