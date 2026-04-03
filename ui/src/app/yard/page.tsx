import Link from "next/link";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function YardModulePage() {
  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Yard"
        title="Yard and garden"
        description="Neville owns outdoor planning, seasonal timing, and the small-but-important work that is easy to forget."
      />

      <section className="grid gap-4 md:grid-cols-2">
        <Link href="/tasks?compose=project" className="block rounded-[1.75rem] border border-border bg-card/90 p-5 transition hover:border-primary/30 hover:bg-primary/5">
          <div className="text-lg font-semibold">Start a yard project</div>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Capture a maintenance plan or outdoor project and let Alfred break it into follow-up work.</p>
        </Link>

        <Link href="/calendar" className="block rounded-[1.75rem] border border-border bg-card/90 p-5 transition hover:border-primary/30 hover:bg-primary/5">
          <div className="text-lg font-semibold">Reserve outdoor time</div>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Pam can hold the right maintenance windows before the season gets away from you.</p>
        </Link>
      </section>

      <Card className="rounded-[1.75rem] border-border bg-card/90">
        <CardHeader>
          <CardTitle>Shared engine support</CardTitle>
          <CardDescription>Neville can use Monte Carlo planning for larger outdoor cost decisions and Eisenhower logic for what should happen first.</CardDescription>
        </CardHeader>
        <CardContent className="text-sm leading-6 text-muted-foreground">
          The heavy analysis still lives in the advanced tools, but the underlying engines are now shared infrastructure for yard planning too.
        </CardContent>
      </Card>
    </div>
  );
}

export const dynamic = "force-dynamic";
