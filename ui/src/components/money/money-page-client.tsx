"use client";

import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/app/empty-state";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { NetWorthPanel } from "@/components/money/net-worth-panel";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { apiFetch, jsonRequest } from "@/lib/api";
import type {
  AgentEngineDecisionRecord,
  MoneyCalendarDashboard,
  MoneyEvent,
  MoneyEventRecurrence,
  MoneyEventStatus,
  NetWorthDashboard,
  YnabCalendarEvent,
} from "@/lib/types";

type MoneyDraft = {
  id?: string;
  title: string;
  amount: string;
  date: string;
  recurrence: MoneyEventRecurrence;
  account: string;
  category: string;
  notes: string;
  status: MoneyEventStatus;
  source: MoneyEvent["source"];
  ynabSync: MoneyEvent["ynabSync"];
};

function createDraft(item?: MoneyEvent): MoneyDraft {
  return {
    id: item?.id,
    title: item?.title || "",
    amount: item?.amount.toString() || "",
    date: item?.date || "",
    recurrence: item?.recurrence || "once",
    account: item?.account || "",
    category: item?.category || "",
    notes: item?.notes || "",
    status: item?.status || "needs_review",
    source: item?.source || "manual",
    ynabSync: item?.ynabSync || "manual",
  };
}

function formatDate(value: string) {
  return value
    ? new Date(`${value}T12:00:00`).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })
    : "No date";
}

function formatDateTime(value: string) {
  return value
    ? new Date(value).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "Not synced yet";
}

function amountClass(amount: number) {
  return amount >= 0 ? "text-emerald-700" : "text-rose-700";
}

export function MoneyPageClient({
  initialEvents,
  initialCalendar,
  initialNetWorth,
  recentAgentDecisions,
}: {
  initialEvents: MoneyEvent[];
  initialCalendar: MoneyCalendarDashboard;
  initialNetWorth: NetWorthDashboard;
  recentAgentDecisions: AgentEngineDecisionRecord[];
}) {
  const [events, setEvents] = useState(initialEvents);
  const [moneyCalendar, setMoneyCalendar] = useState(initialCalendar);
  const [draft, setDraft] = useState(createDraft());
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error" | "neutral">("neutral");
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [filters, setFilters] = useState({
    search: "",
    account: "all",
    category: "all",
    direction: "all",
    lifecycle: "all",
    clearedState: "all",
    amountThreshold: "",
    dateFrom: "",
    dateTo: "",
  });

  const calendarAccounts = useMemo(
    () => Array.from(new Set(moneyCalendar.items.map((item) => item.account).filter(Boolean))).sort(),
    [moneyCalendar.items],
  );
  const calendarCategories = useMemo(
    () => Array.from(new Set(moneyCalendar.items.map((item) => item.category).filter(Boolean))).sort(),
    [moneyCalendar.items],
  );

  const filteredCalendarItems = useMemo(() => {
    return moneyCalendar.items.filter((item) => {
      const threshold = Number(filters.amountThreshold || 0);
      if (filters.search && !`${item.title} ${item.payee} ${item.category} ${item.account}`.toLowerCase().includes(filters.search.toLowerCase())) {
        return false;
      }
      if (filters.account !== "all" && item.account !== filters.account) {
        return false;
      }
      if (filters.category !== "all" && item.category !== filters.category) {
        return false;
      }
      if (filters.direction !== "all" && item.direction !== filters.direction) {
        return false;
      }
      if (filters.lifecycle !== "all" && item.lifecycle !== filters.lifecycle) {
        return false;
      }
      if (filters.clearedState !== "all" && item.clearedState !== filters.clearedState) {
        return false;
      }
      if (threshold > 0 && Math.abs(item.amount) < threshold) {
        return false;
      }
      if (filters.dateFrom && item.date < filters.dateFrom) {
        return false;
      }
      if (filters.dateTo && item.date > filters.dateTo) {
        return false;
      }
      return true;
    });
  }, [filters, moneyCalendar.items]);

  const calendarSummary = useMemo(() => ({
    posted: moneyCalendar.items.filter((item) => item.lifecycle === "posted").length,
    scheduled: moneyCalendar.items.filter((item) => item.lifecycle === "scheduled").length,
    income: moneyCalendar.items.filter((item) => item.direction === "income").length,
    expense: moneyCalendar.items.filter((item) => item.direction === "expense").length,
  }), [moneyCalendar.items]);

  async function runSync() {
    try {
      setSyncing(true);
      const refreshed = await apiFetch<MoneyCalendarDashboard>("/api/money-calendar-sync", { method: "POST" });
      setMoneyCalendar(refreshed);
      setMessage("YNAB calendar sync completed and the latest transaction events were loaded.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "YNAB calendar sync failed.");
      setMessageTone("error");
    } finally {
      setSyncing(false);
    }
  }

  async function saveEvent() {
    if (!draft.title.trim()) {
      setMessage("Money event title is required.");
      setMessageTone("error");
      return;
    }

    if (!draft.date) {
      setMessage("Money event date is required.");
      setMessageTone("error");
      return;
    }

    if (!draft.amount || Number.isNaN(Number(draft.amount))) {
      setMessage("Amount must be a valid number.");
      setMessageTone("error");
      return;
    }

    const payload = {
      title: draft.title,
      amount: Number(draft.amount || 0),
      date: draft.date,
      recurrence: draft.recurrence,
      account: draft.account,
      category: draft.category,
      notes: draft.notes,
      status: draft.status,
      source: draft.source,
      ynabSync: draft.ynabSync,
    };

    try {
      setSaving(true);
      if (draft.id) {
        const updated = await apiFetch<MoneyEvent>(`/api/money-events/${draft.id}`, jsonRequest(payload, { method: "PUT" }));
        setEvents((current) => current.map((event) => (event.id === updated.id ? updated : event)));
      } else {
        const created = await apiFetch<MoneyEvent>("/api/money-events", jsonRequest(payload, { method: "POST" }));
        setEvents((current) => [created, ...current]);
      }

      setDraft(createDraft());
      setMessage("Money event saved.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save money event.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  async function deleteEvent(id: string) {
    try {
      setSaving(true);
      await apiFetch<{ success: true }>(`/api/money-events/${id}`, { method: "DELETE" });
      setEvents((current) => current.filter((item) => item.id !== id));
      if (draft.id === id) {
        setDraft(createDraft());
      }
      setMessage("Money event deleted.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to delete money event.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Money"
        title="Money events and YNAB calendars"
        description="Use YNAB as the source of truth, then let Jarbis mirror posted and scheduled transactions into separate calendar feeds you can filter like any other planning layer."
        actions={<Button onClick={runSync} disabled={syncing}>{syncing ? "Syncing..." : "Sync YNAB calendars"}</Button>}
      />

      {message ? <FeedbackMessage tone={messageTone} message={message} /> : null}

      <NetWorthPanel initialDashboard={initialNetWorth} />

      <Card className="rounded-3xl border-border bg-card/90">
        <CardHeader>
          <CardTitle className="text-xl">Agent intelligence</CardTitle>
          <CardDescription>Powered by Oscar using Monte Carlo planning, with Creed storing reusable decision notes for later comparison.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-2">
          <div className="rounded-2xl border border-border bg-background p-4 text-sm leading-6 text-muted-foreground">
            Oscar uses the shared decision engine for affordability, retirement, and other bigger money tradeoffs. The simulator remains the advanced workspace, but the planning brain now sits behind the module too.
          </div>
          <div className="rounded-2xl border border-border bg-background p-4">
            <div className="text-sm font-medium text-foreground">Recent Oscar decisions</div>
            <div className="mt-3 space-y-3">
              {recentAgentDecisions.length > 0 ? recentAgentDecisions.map((decision) => (
                <div key={decision.id} className="rounded-2xl border border-border px-3 py-3 text-sm">
                  <div className="font-medium text-foreground">{decision.summary}</div>
                  <div className="mt-1 text-xs leading-5 text-muted-foreground">{decision.outputSummary}</div>
                </div>
              )) : (
                <div className="text-sm text-muted-foreground">
                  No saved Oscar analyses yet. Run Home affordability or Retirement guide in the simulator and the latest decision notes will appear here.
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-3xl border-border bg-card/90">
        <CardHeader>
          <CardTitle className="text-xl">Business rules</CardTitle>
          <CardDescription>These rules stay visible because they define how money data should flow through Jarbis.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">Edit in YNAB. Jarbis mirrors the final result into Money views plus the posted and scheduled YNAB calendars.</div>
          <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">The YNAB output calendars are generated read-only views. They help with visibility, but they do not write back to YNAB unless you explicitly enable that later.</div>
          <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">Posted transactions and scheduled transactions stay separate so the Calendar module can filter settled money movement apart from future planned cash activity.</div>
        </CardContent>
      </Card>

      <section className="grid gap-6 xl:grid-cols-[0.78fr_1.22fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <div className="flex items-start justify-between gap-4">
              <div>
                <CardTitle className="text-xl">YNAB calendar sync</CardTitle>
                <CardDescription>Read from YNAB, then update the dedicated posted and scheduled YNAB calendars plus the Jarbis calendar overlay.</CardDescription>
              </div>
              <StatusBadge status={moneyCalendar.providerStatus} />
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="text-sm font-medium">Mapped calendar</div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {moneyCalendar.mappings.length
                    ? moneyCalendar.mappings.map((mapping) => `${mapping.calendarName} (${mapping.calendarId})`).join(" • ")
                    : "No YNAB output calendars found yet."}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="text-sm font-medium">Last synced</div>
                <p className="mt-1 text-sm text-muted-foreground">{formatDateTime(moneyCalendar.lastSyncedAt)}</p>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="text-sm font-medium">Historical mode</div>
                <p className="mt-1 text-sm text-muted-foreground">
                  {moneyCalendar.settings.historicalMode === "all"
                    ? "All available YNAB history"
                    : `Since ${moneyCalendar.settings.historicalSinceDate || "configured date"}`}
                </p>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="text-sm font-medium">Title format</div>
                <p className="mt-1 text-sm text-muted-foreground">{moneyCalendar.settings.titleFormat}</p>
              </div>
            </div>

            <p className="text-sm text-muted-foreground">{moneyCalendar.providerDetail}</p>

            <div className="grid gap-3 md:grid-cols-4">
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="text-sm font-medium">Posted</div>
                <div className="mt-1 text-2xl font-semibold">{calendarSummary.posted}</div>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="text-sm font-medium">Scheduled</div>
                <div className="mt-1 text-2xl font-semibold">{calendarSummary.scheduled}</div>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="text-sm font-medium">Income</div>
                <div className="mt-1 text-2xl font-semibold">{calendarSummary.income}</div>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="text-sm font-medium">Expenses</div>
                <div className="mt-1 text-2xl font-semibold">{calendarSummary.expense}</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">YNAB calendar filters</CardTitle>
            <CardDescription>Filter the synced calendar feed by account, category, direction, status, amount, and date range.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <label className="space-y-2 text-sm">
              <span className="font-medium">Search</span>
              <Input value={filters.search} onChange={(event) => setFilters((current) => ({ ...current, search: event.target.value }))} placeholder="Payee, account, category" />
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">Account</span>
              <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={filters.account} onChange={(event) => setFilters((current) => ({ ...current, account: event.target.value }))}>
                <option value="all">All accounts</option>
                {calendarAccounts.map((account) => <option key={account} value={account}>{account}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">Category</span>
              <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={filters.category} onChange={(event) => setFilters((current) => ({ ...current, category: event.target.value }))}>
                <option value="all">All categories</option>
                {calendarCategories.map((category) => <option key={category} value={category}>{category}</option>)}
              </select>
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">Direction</span>
              <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={filters.direction} onChange={(event) => setFilters((current) => ({ ...current, direction: event.target.value }))}>
                <option value="all">All</option>
                <option value="income">Income</option>
                <option value="expense">Expense</option>
              </select>
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">Lifecycle</span>
              <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={filters.lifecycle} onChange={(event) => setFilters((current) => ({ ...current, lifecycle: event.target.value }))}>
                <option value="all">All</option>
                <option value="posted">Posted</option>
                <option value="scheduled">Scheduled</option>
              </select>
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">Cleared state</span>
              <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={filters.clearedState} onChange={(event) => setFilters((current) => ({ ...current, clearedState: event.target.value }))}>
                <option value="all">All</option>
                <option value="cleared">Cleared</option>
                <option value="uncleared">Uncleared</option>
                <option value="reconciled">Reconciled</option>
                <option value="scheduled">Scheduled</option>
              </select>
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">Minimum absolute amount</span>
              <Input type="number" step="0.01" value={filters.amountThreshold} onChange={(event) => setFilters((current) => ({ ...current, amountThreshold: event.target.value }))} placeholder="100" />
            </label>
            <label className="space-y-2 text-sm">
              <span className="font-medium">Date range</span>
              <div className="grid grid-cols-2 gap-2">
                <Input type="date" value={filters.dateFrom} onChange={(event) => setFilters((current) => ({ ...current, dateFrom: event.target.value }))} />
                <Input type="date" value={filters.dateTo} onChange={(event) => setFilters((current) => ({ ...current, dateTo: event.target.value }))} />
              </div>
            </label>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">YNAB calendar feed</CardTitle>
            <CardDescription>Each row represents a posted or scheduled YNAB transaction mirrored into the correct YNAB output calendar.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {filteredCalendarItems.length === 0 ? (
              <EmptyState title="No synced YNAB calendar items" detail="Run a sync or loosen the current filters to see YNAB transactions here." />
            ) : filteredCalendarItems.map((item: YnabCalendarEvent) => (
              <div key={item.id} className="rounded-2xl border border-border bg-background p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold">{item.title}</h3>
                      <span className="rounded-full border border-border px-2 py-1 text-xs text-muted-foreground">{item.lifecycle}</span>
                      <span className="rounded-full border border-border px-2 py-1 text-xs text-muted-foreground">{item.clearedState}</span>
                      <span className="rounded-full border border-border px-2 py-1 text-xs text-muted-foreground">{item.calendarName}</span>
                    </div>
                    <div className="grid gap-2 text-sm text-muted-foreground md:grid-cols-3">
                      <span>{formatDate(item.date)}</span>
                      <span>{item.payee}</span>
                      <span>{item.account}</span>
                      <span>{item.category}</span>
                      <span>{item.syncKey || "No sync key"}</span>
                      <span>{item.sourceMetadata.ownershipState}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">{item.notes || "No memo."}</p>
                  </div>
                  <div className={`text-xl font-semibold ${amountClass(item.amount)}`}>{item.amount >= 0 ? "+" : ""}${item.amount.toFixed(2)}</div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Recent sync jobs</CardTitle>
            <CardDescription>Recent YNAB-to-calendar refresh runs, so you can see whether the last sync actually happened.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {moneyCalendar.jobs.length === 0 ? (
              <EmptyState title="No sync jobs yet" detail="Run the YNAB calendar sync to create a job history record." />
            ) : moneyCalendar.jobs.map((job) => (
              <div key={job.id} className="rounded-2xl border border-border bg-background p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-medium">{job.jobType}</div>
                    <div className="text-xs text-muted-foreground">{formatDateTime(job.completedAt)}</div>
                  </div>
                  <span className="rounded-full border border-border px-2 py-1 text-xs text-muted-foreground">{job.status}</span>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{job.notes || `${job.itemCount} items processed.`}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.9fr_1.1fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">{draft.id ? "Edit money event" : "New money event"}</CardTitle>
            <CardDescription>Capture planning-only money context in a shape that can live alongside the YNAB calendar feed.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Title</span>
                <Input value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} placeholder="Mortgage" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Amount</span>
                <Input type="number" step="0.01" value={draft.amount} onChange={(event) => setDraft({ ...draft, amount: event.target.value })} />
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Date</span>
                <Input type="date" value={draft.date} onChange={(event) => setDraft({ ...draft, date: event.target.value })} />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Recurrence</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.recurrence} onChange={(event) => setDraft({ ...draft, recurrence: event.target.value as MoneyEventRecurrence })}>
                  <option value="once">Once</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Account</span>
                <Input value={draft.account} onChange={(event) => setDraft({ ...draft, account: event.target.value })} placeholder="Checking" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Category</span>
                <Input value={draft.category} onChange={(event) => setDraft({ ...draft, category: event.target.value })} placeholder="Housing" />
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Source</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.source} onChange={(event) => setDraft({ ...draft, source: event.target.value as MoneyEvent["source"] })}>
                  <option value="manual">Manual</option>
                  <option value="ynab">YNAB</option>
                  <option value="calendar_context">Calendar context</option>
                  <option value="agent">Agent</option>
                </select>
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Write-back mode</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.ynabSync} onChange={(event) => setDraft({ ...draft, ynabSync: event.target.value as MoneyEvent["ynabSync"] })}>
                  <option value="manual">Manual review</option>
                  <option value="disabled">Disabled</option>
                  <option value="explicit_opt_in">Explicit opt-in only</option>
                </select>
              </label>
            </div>

            <label className="space-y-2 text-sm">
              <span className="font-medium">Validation status</span>
              <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as MoneyEventStatus })}>
                <option value="needs_review">Needs review</option>
                <option value="complete">Complete</option>
              </select>
            </label>

            <label className="space-y-2 text-sm">
              <span className="font-medium">Notes</span>
              <Textarea value={draft.notes} onChange={(event) => setDraft({ ...draft, notes: event.target.value })} placeholder="Why this event matters or what still needs review." />
            </label>

            <div className="flex flex-wrap gap-3">
              <Button onClick={saveEvent} disabled={saving}>{saving ? "Saving..." : "Save money event"}</Button>
              <Button variant="outline" onClick={() => setDraft(createDraft())} disabled={saving}>Clear</Button>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Planning events</CardTitle>
            <CardDescription>These are still useful for planning and reminders even when YNAB owns the real transaction details.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {events.length === 0 ? (
              <EmptyState title="No money events yet" detail="Add bills, recurring payments, or planning context that should sit alongside YNAB." />
            ) : events.map((event) => (
              <div key={event.id} className="rounded-2xl border border-border bg-background p-4">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold">{event.title}</h3>
                      <StatusBadge status={event.status} />
                    </div>
                    <div className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
                      <span>${event.amount.toFixed(2)}</span>
                      <span>{event.date}</span>
                      <span>{event.recurrence}</span>
                      <span>{event.account || "No account set"}</span>
                      <span>{event.category || "No category set"}</span>
                      <span>{event.ynabSync}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">{event.notes || "No notes yet."}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setDraft(createDraft(event))}>Edit</Button>
                    <Button variant="outline" onClick={() => void deleteEvent(event.id)} disabled={saving}>Delete</Button>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
