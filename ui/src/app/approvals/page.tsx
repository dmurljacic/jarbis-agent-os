import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { listEmailProcessingRecords } from "@/lib/server/email-pipeline";

export default async function ApprovalsPage() {
  const records = await listEmailProcessingRecords();
  const blocked = records.filter((record) => record.approval.status !== "not_required");

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Approvals"
        title="Approval queue"
        description="Batman keeps risky or ambiguous actions explicit so Jarbis does not silently send, destroy, or schedule the wrong thing."
      />

      <section className="space-y-4">
        {blocked.length > 0 ? (
          blocked.map((record) => (
            <Card key={record.id} className="rounded-[1.75rem] border-border bg-card/90">
              <CardHeader>
                <CardTitle className="text-lg">{record.parsedEmail.subject}</CardTitle>
                <CardDescription>
                  {record.approval.status === "blocked" ? "Blocked until reviewed" : "Approval required before continuing"}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="rounded-2xl border border-border bg-background px-4 py-3 text-sm leading-6 text-muted-foreground">
                  Batman flagged this because {record.approval.blockerReasons.join(" ")}
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  {record.approval.blockerReasons.map((reason) => (
                    <div key={reason} className="rounded-2xl border border-border px-4 py-3 text-sm text-muted-foreground">
                      {reason}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))
        ) : (
          <Card className="rounded-[1.75rem] border-border bg-card/90">
            <CardContent className="px-6 py-10 text-sm text-muted-foreground">
              Nothing is waiting for approval right now.
            </CardContent>
          </Card>
        )}
      </section>
    </div>
  );
}

export const dynamic = "force-dynamic";
