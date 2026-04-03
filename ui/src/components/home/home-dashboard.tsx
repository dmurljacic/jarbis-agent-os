"use client";

import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckSquare,
  CircleDollarSign,
  Home,
  ShoppingBasket,
  Sparkles,
} from "lucide-react";
import { useFocusMode } from "@/components/app/focus-mode-provider";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import type { HomeSnapshot } from "@/lib/types";

type FocusHomeData = {
  todayTasks: Array<{ id: string; title: string; detail: string }>;
  overdueTasks: Array<{ id: string; title: string; detail: string }>;
  todayEvents: Array<{ id: string; title: string; detail: string; calendarLabel: string; calendarColor: string }>;
};

const intentActions = [
  {
    title: "Add task",
    detail: "Capture something quickly and move on.",
    href: "/tasks?compose=quick_task",
    icon: CheckSquare,
  },
  {
    title: "Plan my week",
    detail: "See dates, meals, and events together.",
    href: "/calendar",
    icon: CalendarDays,
  },
  {
    title: "Check money",
    detail: "Review spending, planning, and upcoming cash needs.",
    href: "/money",
    icon: CircleDollarSign,
  },
  {
    title: "Grocery / meal prep",
    detail: "Turn recipes into a calmer week.",
    href: "/meal-plan",
    icon: ShoppingBasket,
  },
  {
    title: "Home / projects",
    detail: "Open the bigger work that needs planning.",
    href: "/tasks?compose=project",
    icon: Home,
  },
];

const doingLinks = [
  { title: "Tasks", detail: "Inbox, today, upcoming, and reminders.", href: "/tasks" },
  { title: "Calendar", detail: "Dates, events, meals, and planning blocks.", href: "/calendar" },
  { title: "Grocery", detail: "Shopping list with recipe context.", href: "/grocery" },
  { title: "Projects", detail: "Bigger multi-step work through Tasks.", href: "/tasks?compose=project" },
];

const thinkingLinks = [
  { title: "Money", detail: "Spending context, sync, and upcoming decisions.", href: "/money" },
  { title: "CFO", detail: "Scenario planning and household strategy.", href: "/cfo" },
  { title: "Ask Jarbis", detail: "Use Ollama for planning and decisions.", href: "/chat" },
];

function FocusListSection({
  title,
  detail,
  items,
  kind,
}: {
  title: string;
  detail: string;
  items: Array<{ id: string; title: string; detail: string; calendarLabel?: string; calendarColor?: string }>;
  kind: "task" | "event";
}) {
  return (
    <Card className="rounded-[1.75rem] border-border bg-card/90">
      <CardHeader>
        <CardTitle className="text-xl">{title}</CardTitle>
        <CardDescription>{detail}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {items.length > 0 ? (
          items.map((item) => (
            <div key={item.id} className="rounded-2xl border border-border bg-background px-4 py-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium">{item.title}</div>
                  <p className="mt-1 text-sm text-muted-foreground">{item.detail}</p>
                </div>
                {kind === "event" && item.calendarLabel ? (
                  <span
                    className="rounded-full border border-border px-2 py-1 text-xs text-muted-foreground"
                    style={{ borderColor: item.calendarColor || undefined }}
                  >
                    {item.calendarLabel}
                  </span>
                ) : null}
              </div>
            </div>
          ))
        ) : (
          <div className="rounded-2xl border border-dashed border-border bg-background px-4 py-6 text-sm text-muted-foreground">
            Nothing needs attention here today.
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function HomeDashboard({
  snapshot,
  focusData,
}: {
  snapshot: HomeSnapshot;
  focusData: FocusHomeData;
}) {
  const { focusMode } = useFocusMode();
  const taskMetric = snapshot.metrics.find((metric) => metric.label === "Open tasks");
  const groceryMetric = snapshot.metrics.find((metric) => metric.label === "Grocery");
  const nextDinner = snapshot.activePlans.find((plan) => plan.detail !== "No dinner assigned yet");
  const focusItems = snapshot.assistantBrief.focusItems.slice(0, 3);
  const suggestions = snapshot.assistantSuggestions.slice(0, 3);

  if (focusMode) {
    return (
      <div className="space-y-8">
        <PageHeader
          eyebrow="Today Mode"
          title="Just what matters today"
          description="Focus Mode hides the rest so you can move through today without extra noise."
        />

        <section className="grid gap-6 xl:grid-cols-2">
          <FocusListSection
            title="Today's tasks"
            detail="What is due, scheduled, or worth handling today."
            items={focusData.todayTasks}
            kind="task"
          />
          <FocusListSection
            title="Overdue"
            detail="Anything that already slipped and needs a choice."
            items={focusData.overdueTasks}
            kind="task"
          />
          <FocusListSection
            title="Today's events"
            detail="Calendar items already on the day."
            items={focusData.todayEvents}
            kind="event"
          />

          <Card className="rounded-[1.75rem] border-border bg-card/90">
            <CardHeader>
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <CardTitle className="text-xl">Jarbis suggests</CardTitle>
                  <CardDescription>One to three grounded nudges for the day.</CardDescription>
                </div>
                <StatusBadge status={snapshot.assistantStatus.status} />
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {suggestions.map((suggestion) => (
                <Link
                  key={suggestion.title}
                  href={suggestion.href}
                  className="block rounded-2xl border border-border bg-background px-4 py-4 transition hover:border-primary/30 hover:bg-primary/5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium">{suggestion.title}</div>
                      <p className="mt-2 text-sm leading-6 text-muted-foreground">{suggestion.detail}</p>
                    </div>
                    <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  </div>
                </Link>
              ))}
            </CardContent>
          </Card>
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Home"
        title="What do you want to do?"
        description="Start with the next action, not the whole system. Jarbis keeps the rest nearby when you need it."
      />

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {intentActions.map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.title}
              href={action.href}
              className="rounded-[1.75rem] border border-border bg-card/90 p-5 transition hover:border-primary/30 hover:bg-primary/5"
            >
              <div className="flex items-center gap-3">
                <div className="rounded-2xl bg-primary/10 p-3 text-primary">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-lg font-semibold">{action.title}</div>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">{action.detail}</p>
                </div>
              </div>
            </Link>
          );
        })}
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
        <Card className="rounded-[1.75rem] border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Focus today</CardTitle>
            <CardDescription>Just the handful of things most likely to move the day forward.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-2xl border border-border bg-background px-4 py-4">
              <div className="font-medium">Tasks that need attention</div>
              <p className="mt-2 text-sm text-muted-foreground">
                {taskMetric?.detail || "Your task list is steady right now."}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-background px-4 py-4">
              <div className="font-medium">Next meal anchor</div>
              <p className="mt-2 text-sm text-muted-foreground">
                {nextDinner ? `${nextDinner.title}: ${nextDinner.detail}` : "No dinner is assigned yet. Open Meal Plan when you want to map the week."}
              </p>
            </div>
            <div className="rounded-2xl border border-border bg-background px-4 py-4">
              <div className="font-medium">Grocery pressure</div>
              <p className="mt-2 text-sm text-muted-foreground">
                {groceryMetric?.detail || "Your grocery list is under control."}
              </p>
            </div>
            {snapshot.pendingApprovals.length > 0 ? (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-background px-4 py-4">
                <div>
                  <div className="font-medium">Waiting for review</div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {snapshot.pendingApprovals.length} recipe {snapshot.pendingApprovals.length === 1 ? "upload is" : "uploads are"} still waiting.
                  </p>
                </div>
                <StatusBadge status="pending" />
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="rounded-[1.75rem] border-border bg-card/90">
          <CardHeader>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <CardTitle className="text-xl">Jarbis suggests</CardTitle>
                <CardDescription>Small nudges grounded in the data already inside your system.</CardDescription>
              </div>
              <StatusBadge status={snapshot.assistantStatus.status} />
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {suggestions.map((suggestion) => (
              <Link
                key={suggestion.title}
                href={suggestion.href}
                className="block rounded-2xl border border-border bg-background px-4 py-4 transition hover:border-primary/30 hover:bg-primary/5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium">{suggestion.title}</div>
                    <p className="mt-2 text-sm leading-6 text-muted-foreground">{suggestion.detail}</p>
                  </div>
                  <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                </div>
              </Link>
            ))}

            <div className="rounded-2xl border border-border bg-background px-4 py-4">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Sparkles className="h-4 w-4 text-primary" />
                Assistant summary
              </div>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{snapshot.assistantBrief.summary}</p>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <Card className="rounded-[1.75rem] border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Doing</CardTitle>
            <CardDescription>Operational surfaces for getting things done.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {doingLinks.map((item) => (
              <Link
                key={item.title}
                href={item.href}
                className="flex items-start justify-between gap-3 rounded-2xl border border-border bg-background px-4 py-4 transition hover:border-primary/30 hover:bg-primary/5"
              >
                <div className="min-w-0">
                  <div className="font-medium">{item.title}</div>
                  <p className="mt-1 text-sm text-muted-foreground">{item.detail}</p>
                </div>
                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card className="rounded-[1.75rem] border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Thinking</CardTitle>
            <CardDescription>Strategy, tradeoffs, and assistant-guided decisions.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {thinkingLinks.map((item) => (
              <Link
                key={item.title}
                href={item.href}
                className="flex items-start justify-between gap-3 rounded-2xl border border-border bg-background px-4 py-4 transition hover:border-primary/30 hover:bg-primary/5"
              >
                <div className="min-w-0">
                  <div className="font-medium">{item.title}</div>
                  <p className="mt-1 text-sm text-muted-foreground">{item.detail}</p>
                </div>
                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </CardContent>
        </Card>
      </section>

      <section>
        <Card className="rounded-[1.75rem] border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">What Jarbis is watching</CardTitle>
            <CardDescription>High-signal focus items that help you decide what deserves attention first.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 md:grid-cols-3">
            {focusItems.map((item) => (
              <div key={item.title} className="rounded-2xl border border-border bg-background px-4 py-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="font-medium">{item.title}</div>
                  <StatusBadge status={item.level === "high" ? "high" : "medium"} />
                </div>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{item.detail}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
