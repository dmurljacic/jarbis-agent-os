"use client";

import React, { startTransition, useEffect, useState } from "react";
import {
  Home,
  MessageSquare,
  CalendarDays,
  Database,
  Wrench,
  Receipt,
  ShoppingCart,
  ChefHat,
  Search,
  Mic,
  Camera,
  Bell,
  CheckCircle2,
  AlertTriangle,
  Clock3,
  ArrowRight,
  Sparkles,
  ClipboardList,
  Hammer,
  Menu,
  X,
  Wallet,
  Bot,
  RefreshCcw,
  LoaderCircle,
  Server,
  LayoutGrid,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { RecipeReviewModal, type RecipeDraft, type ReviewableRecipe } from './RecipeReviewModal';

type DashboardSuggestion = {
  title: string;
  detail: string;
  target: "ask" | "plans" | "memory" | "review" | "tools";
};

type DashboardBriefResponse = {
  summary: string;
  quick_actions: DashboardSuggestion[];
  suggestions: DashboardSuggestion[];
  focus_items: Array<{
    title: string;
    detail: string;
    level: "high" | "medium";
  }>;
  metadata: {
    model: string;
    source: "ollama" | "fallback";
    recipe_count: number;
    pending_approvals: number;
    active_plan_count: number;
  };
};

type AppView = "home" | "ask" | "plans" | "calendar" | "overview" | "memory" | "review" | "tools";
type Meal = { name: string; ingredients: string[] };
type Project = {
  title: string;
  description: string;
  targetDate: string;
  status: string;
  priority: string;
  estimatedCost: number;
};
type Task = {
  id: number;
  title: string;
  urgent: boolean;
  important: boolean;
  project?: string;
  dueDate?: string;
  reminderAt?: string;
  notes?: string;
  rationale?: string;
};

function jumpTo(setCurrent: (value: AppView) => void, target: DashboardSuggestion["target"]) {
  setCurrent(target);
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <Badge variant="secondary" className="rounded-full px-3 py-1 text-xs">
      {children}
    </Badge>
  );
}

function SectionHeader({
  title,
  desc,
  action,
}: {
  title: string;
  desc?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {desc ? <p className="mt-1 text-sm text-muted-foreground">{desc}</p> : null}
      </div>
      {action}
    </div>
  );
}

function Sidebar({
  current,
  setCurrent,
  mobileOpen,
  setMobileOpen,
}: {
  current: string;
  setCurrent: (value: AppView) => void;
  mobileOpen: boolean;
  setMobileOpen: (value: boolean) => void;
}) {
  return (
    <>
      <div className="hidden lg:flex lg:w-72 lg:flex-col lg:border-r lg:bg-background/70">
        <div className="border-b p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="font-semibold">Jarbis</div>
              <div className="text-xs text-muted-foreground">
                Personal operating system
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-1 p-3">
          <button
            onClick={() => setCurrent("home")}
            className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-sm ${
              current === "home" ? "bg-primary text-primary-foreground" : "hover:bg-muted"
            }`}
          >
            <Home className="h-4 w-4" />
            <span>Home</span>
          </button>

          <button
            onClick={() => setCurrent("ask")}
            className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-sm ${
              current === "ask" ? "bg-primary text-primary-foreground" : "hover:bg-muted"
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            <span>Ask</span>
          </button>

          <button
            onClick={() => setCurrent("plans")}
            className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-sm ${
              current === "plans" ? "bg-primary text-primary-foreground" : "hover:bg-muted"
            }`}
          >
            <CalendarDays className="h-4 w-4" />
            <span>Plans</span>
          </button>

          <button
            onClick={() => setCurrent("calendar")}
            className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-sm ${
              current === "calendar" ? "bg-primary text-primary-foreground" : "hover:bg-muted"
            }`}
          >
            <CalendarDays className="h-4 w-4" />
            <span>Calendar</span>
          </button>

          <button
            onClick={() => setCurrent("overview")}
            className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-sm ${
              current === "overview" ? "bg-primary text-primary-foreground" : "hover:bg-muted"
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
            <span>Overview</span>
          </button>

          <button
            onClick={() => setCurrent("memory")}
            className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-sm ${
              current === "memory" ? "bg-primary text-primary-foreground" : "hover:bg-muted"
            }`}
          >
            <Database className="h-4 w-4" />
            <span>Memory</span>
          </button>

          <button
            onClick={() => setCurrent("review")}
            className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-sm ${
              current === "review" ? "bg-primary text-primary-foreground" : "hover:bg-muted"
            }`}
          >
            <Receipt className="h-4 w-4" />
            <span>Review</span>
          </button>

          <button
            onClick={() => setCurrent("tools")}
            className={`flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-sm ${
              current === "tools" ? "bg-primary text-primary-foreground" : "hover:bg-muted"
            }`}
          >
            <Wrench className="h-4 w-4" />
            <span>Tools</span>
          </button>
        </div>

        <div className="mt-auto border-t p-4">
          <Card className="rounded-2xl">
            <CardContent className="space-y-3 p-4">
              <div className="text-sm font-medium">Approval queue</div>
              <div className="text-3xl font-semibold">3</div>
              <p className="text-xs text-muted-foreground">
                Receipt reviews, sync rules, and vendor mapping are waiting for confirmation.
              </p>
              <Button className="w-full rounded-2xl" onClick={() => setCurrent("memory")}>Open queue</Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {mobileOpen ? (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <div
            className="absolute inset-y-0 left-0 w-[84%] max-w-xs border-r bg-background p-4 z-50"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary/10">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <div className="font-semibold">Jarbis</div>
                  <div className="text-xs text-muted-foreground">Web + mobile shell</div>
                </div>
              </div>

              <Button
                variant="ghost"
                size="icon"
                className="rounded-2xl"
                onClick={() => setMobileOpen(false)}
              >
                <X className="h-5 w-5" />
              </Button>
            </div>

            <div className="space-y-2">
              <button
                onClick={() => {
                  setCurrent("home");
                  setMobileOpen(false);
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-muted/50 px-3 py-3 text-sm"
              >
                <Home className="h-4 w-4" />
                <span>Home</span>
              </button>

              <button
                onClick={() => {
                  setCurrent("ask");
                  setMobileOpen(false);
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-muted/50 px-3 py-3 text-sm"
              >
                <MessageSquare className="h-4 w-4" />
                <span>Ask</span>
              </button>

              <button
                onClick={() => {
                  setCurrent("plans");
                  setMobileOpen(false);
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-muted/50 px-3 py-3 text-sm"
              >
                <CalendarDays className="h-4 w-4" />
                <span>Plans</span>
              </button>

              <button
                onClick={() => {
                  setCurrent("calendar");
                  setMobileOpen(false);
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-muted/50 px-3 py-3 text-sm"
              >
                <CalendarDays className="h-4 w-4" />
                <span>Calendar</span>
              </button>

              <button
                onClick={() => {
                  setCurrent("overview");
                  setMobileOpen(false);
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-muted/50 px-3 py-3 text-sm"
              >
                <LayoutGrid className="h-4 w-4" />
                <span>Overview</span>
              </button>

              <button
                onClick={() => {
                  setCurrent("memory");
                  setMobileOpen(false);
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-muted/50 px-3 py-3 text-sm"
              >
                <Database className="h-4 w-4" />
                <span>Memory</span>
              </button>

              <button
                onClick={() => {
                  setCurrent("review");
                  setMobileOpen(false);
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-muted/50 px-3 py-3 text-sm"
              >
                <Receipt className="h-4 w-4" />
                <span>Review</span>
              </button>

              <button
                onClick={() => {
                  setCurrent("tools");
                  setMobileOpen(false);
                }}
                className="flex w-full items-center gap-3 rounded-2xl bg-muted/50 px-3 py-3 text-sm"
              >
                <Wrench className="h-4 w-4" />
                <span>Tools</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function TopBar({ setMobileOpen, setCurrent }: { setMobileOpen: (value: boolean) => void; setCurrent: (value: AppView) => void }) {
  return (
    <div className="sticky top-0 z-20 border-b bg-background/85 backdrop-blur">
      <div className="flex items-center gap-3 px-4 py-3 lg:px-6">
        <Button
          variant="outline"
          size="icon"
          className="rounded-2xl lg:hidden"
          onClick={() => setMobileOpen(true)}
        >
          <Menu className="h-5 w-5" />
        </Button>

        <div className="relative max-w-2xl flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search, ask Ollama, or jump to plans…"
            className="h-11 rounded-2xl pl-9"
          />
        </div>

        <Button variant="outline" className="hidden rounded-2xl sm:inline-flex" onClick={() => setCurrent("ask")}>
          Cmd K
        </Button>
        <Button variant="outline" size="icon" className="rounded-2xl" onClick={() => setCurrent("review")}>
          <Bell className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

function HomeView({ setCurrent }: { setCurrent: (value: AppView) => void }) {
  const [brief, setBrief] = useState<DashboardBriefResponse | null>(null);
  const [loadingBrief, setLoadingBrief] = useState(true);

  const loadBrief = async () => {
    setLoadingBrief(true);
    try {
      const response = await fetch("/api/dashboard-brief");
      if (!response.ok) {
        throw new Error("Failed to load dashboard brief");
      }

      const data = await response.json() as DashboardBriefResponse;
      startTransition(() => {
        setBrief(data);
      });
    } catch (error) {
      console.error("Dashboard brief error:", error);
    } finally {
      setLoadingBrief(false);
    }
  };

  useEffect(() => {
    void loadBrief();
  }, []);

  const summary = brief?.summary || "Jarbis is organizing your approvals, saved recipes, and active plans into a tighter daily flow.";
  const quickActions = brief?.quick_actions || [
    { title: "Review recipe approvals", detail: "Open the recipe queue and save pending uploads.", target: "memory" },
    { title: "Open active plans", detail: "Jump straight into the current plan workflow.", target: "plans" },
    { title: "Ask Jarbis", detail: "Use the local assistant to turn context into action.", target: "ask" },
  ];
  const suggestions = brief?.suggestions || [];
  const focusItems = brief?.focus_items || [];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 xl:grid-cols-[1.35fr_0.95fr]">
        <Card className="overflow-hidden rounded-[32px] border-0 shadow-sm">
          <CardContent className="bg-gradient-to-br from-background via-background to-emerald-50 p-5 md:p-6">
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="rounded-full">Right Now</Badge>
                    <Badge variant="outline" className="rounded-full px-3 py-1">
                      <Bot className="mr-1.5 h-3.5 w-3.5" />
                      {brief?.metadata.source === "ollama" ? `Local LLM: ${brief.metadata.model}` : "Fallback guidance"}
                    </Badge>
                  </div>
                  <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
                    Focus on what matters now
                  </h1>
                  <p className="max-w-2xl text-sm text-muted-foreground md:text-base">
                    {summary}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button className="rounded-2xl" onClick={() => setCurrent("ask")}>
                    Ask Jarbis
                  </Button>
                  <Button variant="outline" className="rounded-2xl" onClick={() => setCurrent("memory")}>
                    Review approvals
                  </Button>
                  <Button variant="ghost" className="rounded-2xl" onClick={() => void loadBrief()}>
                    {loadingBrief ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCcw className="mr-2 h-4 w-4" />}
                    Refresh brief
                  </Button>
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                {quickActions.map((action) => (
                  <button
                    key={action.title}
                    className="rounded-3xl border bg-background/90 p-4 text-left transition hover:bg-muted/30"
                    onClick={() => jumpTo(setCurrent, action.target)}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="text-sm font-semibold">{action.title}</div>
                      <ArrowRight className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="mt-2 text-sm text-muted-foreground">{action.detail}</div>
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-[32px] border-0 shadow-sm">
          <CardContent className="grid grid-cols-2 gap-3 p-5 md:p-6">
            {[
              ["Pending approvals", `${brief?.metadata.pending_approvals ?? 0}`],
              ["Active plans", `${brief?.metadata.active_plan_count ?? 0}`],
              ["Saved recipes", `${brief?.metadata.recipe_count ?? 0}`],
              ["Assistant mode", brief?.metadata.source === "ollama" ? "Local" : "Fallback"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl bg-muted/50 p-4">
                <div className="text-xs text-muted-foreground">{label}</div>
                <div className="mt-1 text-2xl font-semibold">{value}</div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1.1fr_1fr_1fr]">
        <Card className="rounded-[28px] border-0 shadow-sm">
          <CardHeader>
            <SectionHeader title="Pending Approvals" desc="The fastest way to keep Jarbis trustworthy is to clear the review queue." />
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-3xl border bg-muted/20 p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">Recipe review queue</div>
                  <div className="mt-1 text-sm text-muted-foreground">
                    {brief?.metadata.pending_approvals
                      ? `${brief.metadata.pending_approvals} uploaded recipes are waiting for review and save.`
                      : "No recipe approvals are waiting right now."}
                  </div>
                </div>
                <Button className="rounded-2xl" onClick={() => setCurrent("memory")}>
                  Open queue
                </Button>
              </div>
            </div>

            {focusItems.length > 0 ? (
              focusItems.map((item) => (
                <div key={item.title} className="flex items-start gap-3 rounded-2xl border p-4">
                  {item.level === "high" ? <AlertTriangle className="mt-0.5 h-5 w-5" /> : <Clock3 className="mt-0.5 h-5 w-5" />}
                  <div>
                    <div className="text-sm font-medium">{item.title}</div>
                    <div className="mt-1 text-sm text-muted-foreground">{item.detail}</div>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-2xl border p-4 text-sm text-muted-foreground">
                {loadingBrief ? "Building your local assistant brief..." : "No focus items right now."}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-[28px] border-0 shadow-sm">
          <CardHeader>
            <SectionHeader title="Assistant Suggestions" desc="Grounded suggestions from your local Ollama workflow." />
          </CardHeader>
          <CardContent className="space-y-3">
            {suggestions.length > 0 ? (
              suggestions.map((suggestion) => (
                <button
                  key={suggestion.title}
                  className="w-full rounded-3xl border bg-muted/30 p-4 text-left transition hover:bg-muted/50"
                  onClick={() => jumpTo(setCurrent, suggestion.target)}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold">{suggestion.title}</div>
                      <div className="mt-1 text-sm text-muted-foreground">{suggestion.detail}</div>
                    </div>
                    <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  </div>
                </button>
              ))
            ) : (
              <div className="rounded-2xl border p-4 text-sm text-muted-foreground">
                {loadingBrief ? "Waiting for Ollama to assemble suggestions..." : "No suggestions available."}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-[28px] border-0 shadow-sm">
          <CardHeader>
            <SectionHeader title="Active Plans" desc="Keep plans visible so the assistant can steer today’s work." />
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-3xl border bg-muted/20 p-4">
              <div className="flex items-center gap-2 text-sm font-medium">
                <CalendarDays className="h-4 w-4" />
                Meal plans in motion
              </div>
              <div className="mt-2 text-sm text-muted-foreground">
                {brief?.metadata.active_plan_count
                  ? `${brief.metadata.active_plan_count} dinner slots are active in your current meal plan.`
                  : "No active meal plan found yet."}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="outline" size="sm" className="rounded-full" onClick={() => setCurrent("plans")}>
                  Open plans
                </Button>
                <Button variant="outline" size="sm" className="rounded-full" onClick={() => setCurrent("ask")}>
                  Ask for a new plan
                </Button>
              </div>
            </div>

            <div className="rounded-3xl border bg-background p-4">
              <div className="flex items-center gap-2 text-sm font-medium">
                <Server className="h-4 w-4" />
                Local assistant status
              </div>
              <div className="mt-2 text-sm text-muted-foreground">
                {brief?.metadata.source === "ollama"
                  ? `Ollama is online and generating suggestions with ${brief.metadata.model}.`
                  : "Ollama is unavailable, so Jarbis is using built-in local fallback guidance."}
              </div>
              <div className="mt-4">
                <Button variant="outline" size="sm" className="rounded-full" onClick={() => setCurrent("ask")}>
                  Open assistant
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
        <Card className="rounded-[28px] border-0 shadow-sm">
          <CardHeader>
            <SectionHeader title="Quick Actions" desc="Shortcuts that move the highest-value workflows forward." />
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            {[
              ["Review recipes", <ChefHat key="c" className="mb-3 h-5 w-5" />, "memory"],
              ["Open active plans", <CalendarDays key="p" className="mb-3 h-5 w-5" />, "plans"],
              ["Ask local assistant", <Bot key="b" className="mb-3 h-5 w-5" />, "ask"],
              ["Scan receipt", <Receipt key="r" className="mb-3 h-5 w-5" />, "review"],
              ["Build grocery list", <ShoppingCart key="s" className="mb-3 h-5 w-5" />, "ask"],
              ["Review budget", <Wallet key="w" className="mb-3 h-5 w-5" />, "tools"],
            ].map(([label, icon, target]) => (
              <button
                key={label as string}
                className="rounded-2xl border p-4 text-left transition hover:bg-muted/40"
                onClick={() => setCurrent(target as AppView)}
              >
                {icon}
                <div className="text-sm font-medium leading-snug">{label}</div>
              </button>
            ))}
          </CardContent>
        </Card>

        <Card className="rounded-[28px] border-0 shadow-sm">
          <CardHeader>
            <SectionHeader
              title="Assistant Notes"
              desc="What Jarbis is optimizing for in this local-first build."
            />
          </CardHeader>
          <CardContent className="space-y-3">
            {[
              "Keep approvals visible so uploads do not disappear into the system.",
              "Use local Ollama to turn saved recipes and current plans into useful next actions.",
              "Bias the home screen toward active work instead of generic navigation.",
              "Make the assistant feel operational, not just conversational.",
            ].map((note) => (
              <div
                key={note}
                className="flex items-start justify-between gap-3 rounded-2xl bg-muted/50 p-4"
              >
                <div className="text-sm">{note}</div>
                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function AskView({ setCurrent }: { setCurrent: (value: AppView) => void }) {
  const [draftPrompt, setDraftPrompt] = useState("Create a 5-day meal plan using recipes I already have and make a Costco-first grocery list.");
  const [composerMode, setComposerMode] = useState<"text" | "camera" | "voice">("text");

  const recentPrompts = [
    "Compare DIY vs contractor for painting the guest room",
    "What should I mow this week based on weather?",
    "Find what’s new on Prime that matches our taste",
    "Show YNAB target changes from last month",
  ];

  return (
    <div className="grid gap-4 xl:grid-cols-[1.3fr_0.9fr]">
      <Card className="min-h-[72vh] rounded-[28px] border-0 shadow-sm">
        <CardHeader>
          <SectionHeader
            title="Ask Jarbis"
            desc="Chat is strongest when it is grounded in plans, memory, and tools."
          />
        </CardHeader>
        <CardContent className="flex h-full flex-col space-y-5">
          <div className="flex flex-wrap gap-2">
            <Pill>General</Pill>
            <Pill>Money</Pill>
            <Pill>Meals</Pill>
            <Pill>Home</Pill>
            <Pill>Yard</Pill>
            <Pill>Entertainment</Pill>
          </div>

          <div className="flex flex-wrap gap-2">
            <Badge variant="outline" className="rounded-full px-3 py-1">Use calendar</Badge>
            <Badge variant="outline" className="rounded-full px-3 py-1">Use YNAB</Badge>
            <Badge variant="outline" className="rounded-full px-3 py-1">Use recipes</Badge>
            <Badge variant="outline" className="rounded-full px-3 py-1">Use weather</Badge>
            <Badge variant="outline" className="rounded-full px-3 py-1">Use receipts</Badge>
          </div>

          <div className="flex-1 space-y-4 rounded-[24px] bg-muted/40 p-4 md:p-5">
            <div className="ml-auto max-w-[85%] rounded-3xl bg-primary px-4 py-3 text-sm text-primary-foreground">
              {draftPrompt}
            </div>

            <div className="max-w-[90%] space-y-3 rounded-3xl border bg-background px-4 py-4 text-sm">
              <div>
                I can do that. I’d build it in three parts: existing recipes,
                pantry-aware suggestions, and a Costco-focused grocery list.
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" className="rounded-full" onClick={() => setCurrent("plans")}>Save plan</Button>
                <Button variant="outline" size="sm" className="rounded-full" onClick={() => setCurrent("memory")}>Add to grocery list</Button>
                <Button variant="outline" size="sm" className="rounded-full" onClick={() => setCurrent("memory")}>Open recipes</Button>
                <Button variant="outline" size="sm" className="rounded-full" onClick={() => setCurrent("calendar")}>Turn into weekly plan</Button>
              </div>
            </div>
          </div>

          <div className="rounded-[24px] border p-3 md:p-4">
            <div className="mb-3 flex flex-wrap gap-2">
              <Badge variant={composerMode === "text" ? "default" : "outline"} className="cursor-pointer rounded-full px-3 py-1" onClick={() => setComposerMode("text")}>Text</Badge>
              <Badge variant={composerMode === "camera" ? "default" : "outline"} className="cursor-pointer rounded-full px-3 py-1" onClick={() => setComposerMode("camera")}>Image context</Badge>
              <Badge variant={composerMode === "voice" ? "default" : "outline"} className="cursor-pointer rounded-full px-3 py-1" onClick={() => setComposerMode("voice")}>Voice note</Badge>
            </div>
            <div className="flex gap-2">
              <Input
                className="h-12 rounded-2xl"
                placeholder="Ask anything…"
                value={draftPrompt}
                onChange={(event) => setDraftPrompt(event.target.value)}
              />
              <Button variant="outline" size="icon" className="h-12 w-12 rounded-2xl" onClick={() => setComposerMode("camera")}>
                <Camera className="h-5 w-5" />
              </Button>
              <Button variant="outline" size="icon" className="h-12 w-12 rounded-2xl" onClick={() => setComposerMode("voice")}>
                <Mic className="h-5 w-5" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <Card className="rounded-[28px] border-0 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Recent prompts</CardTitle>
            <CardDescription>Helpful starting points for mobile and web.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {recentPrompts.map((p) => (
              <button
                key={p}
                className="w-full rounded-2xl bg-muted/50 p-3 text-left text-sm transition hover:bg-muted"
                onClick={() => setDraftPrompt(p)}
              >
                {p}
              </button>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function PlansView({
  meals,
  tasks,
  setTasks,
  projects,
  addProject,
  newProject,
  setNewProject,
  setCurrent,
  initialTab,
}: {
  meals: Meal[];
  tasks: Task[];
  setTasks: React.Dispatch<React.SetStateAction<Task[]>>;
  projects: Project[];
  addProject: () => void;
  newProject: Project;
  setNewProject: (project: Project) => void;
  setCurrent: (value: AppView) => void;
  initialTab?: "tasks" | "calendar" | "projects" | "overview";
}) {
  const [activeTab, setActiveTab] = useState(initialTab || "tasks");
  const [newTask, setNewTask] = useState<Omit<Task, "id" | "urgent" | "important">>({
    title: "",
    project: "",
    dueDate: "",
    reminderAt: "",
    notes: "",
  });
  const [matrixSource, setMatrixSource] = useState<"manual" | "ollama" | "fallback">("manual");
  const [matrixBusy, setMatrixBusy] = useState(false);

  const planDates = meals.map((meal, index) => {
    const day = new Date(2026, 2, 22 + index);
    return {
      key: `${meal.name}-${index}`,
      date: day,
      label: day.toLocaleDateString(undefined, { month: "short", day: "numeric" }),
      meal,
    };
  });

  const addNewTask = () => {
    if (!newTask.title?.trim()) {
      return;
    }

    setTasks((prev) => [
      {
        id: Date.now(),
        title: newTask.title.trim(),
        urgent: false,
        important: Boolean(newTask.project),
        project: newTask.project || "",
        dueDate: newTask.dueDate || "",
        reminderAt: newTask.reminderAt || "",
        notes: newTask.notes || "",
      },
      ...prev,
    ]);
    setNewTask({
      title: "",
      project: "",
      dueDate: "",
      reminderAt: "",
      notes: "",
    });
  };

  const sortTasksByPriority = () => {
    setTasks((prev) =>
      [...prev].sort((a, b) => Number(b.urgent) + Number(b.important) * 2 - (Number(a.urgent) + Number(a.important) * 2)).reverse()
    );
  };

  const archiveCompleted = () => {
    setTasks((prev) => prev.filter((task) => task.urgent || task.important));
  };

  const runOllamaMatrix = async () => {
    setMatrixBusy(true);
    try {
      const response = await fetch("/api/eisenhower", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tasks: tasks.map((task) => ({
            id: task.id,
            title: task.title,
            project: task.project,
            dueDate: task.dueDate,
            reminderAt: task.reminderAt,
            notes: task.notes,
          })),
          projects: projects.map((project) => project.title),
        }),
      });

      if (!response.ok) {
        throw new Error("Failed to classify tasks");
      }

      const data = await response.json() as {
        items: Array<{ id: number; urgent: boolean; important: boolean; rationale: string }>;
        source: "ollama" | "fallback";
      };

      setTasks((prev) =>
        prev.map((task) => {
          const classified = data.items.find((item) => item.id === task.id);
          return classified
            ? {
                ...task,
                urgent: classified.urgent,
                important: classified.important,
                rationale: classified.rationale,
              }
            : task;
        })
      );
      setMatrixSource(data.source);
    } catch (error) {
      console.error("Eisenhower sort failed:", error);
      setMatrixSource("fallback");
    } finally {
      setMatrixBusy(false);
    }
  };

  const urgentImportantCount = tasks.filter((task) => task.urgent && task.important).length;
  const projectStatusCounts = {
    active: projects.filter((project) => project.status === "Active" || project.status === "In Progress").length,
    planning: projects.filter((project) => project.status === "Planning").length,
    completed: projects.filter((project) => project.status === "Completed").length,
  };

  return (
    <div className="space-y-4">
      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as "calendar" | "tasks" | "overview" | "projects")} className="w-full">
        <TabsList className="grid h-auto w-full grid-cols-4 rounded-2xl p-1">
          <TabsTrigger value="tasks" className="rounded-2xl">Tasks</TabsTrigger>
          <TabsTrigger value="calendar" className="rounded-2xl">Calendar</TabsTrigger>
          <TabsTrigger value="projects" className="rounded-2xl">Projects</TabsTrigger>
          <TabsTrigger value="overview" className="rounded-2xl">Overview</TabsTrigger>
        </TabsList>

        <TabsContent value="tasks" className="mt-4">
          <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
            <Card className="rounded-[28px] border-0 shadow-sm">
              <CardHeader>
                <SectionHeader
                  title="Task list"
                  desc="Tasks, reminders, and project tags in one place."
                />
              </CardHeader>
              <CardContent className="space-y-3">
                {tasks.map((task) => (
                  <div key={task.id} className="rounded-2xl border p-4">
                    <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                      <div className="flex items-start gap-3">
                        <CheckCircle2 className="mt-0.5 h-5 w-5 text-green-500" />
                        <div>
                          <div className="text-sm font-medium">{task.title}</div>
                          <div className="mt-2 flex flex-wrap gap-2">
                            {task.project ? <Badge variant="outline">{task.project}</Badge> : null}
                            {task.dueDate ? <Badge variant="secondary">Due {task.dueDate}</Badge> : null}
                            {task.reminderAt ? <Badge variant="secondary">Reminder {task.reminderAt.replace("T", " ")}</Badge> : null}
                          </div>
                          {task.notes ? <div className="mt-2 text-sm text-muted-foreground">{task.notes}</div> : null}
                          {task.rationale ? <div className="mt-2 text-xs text-muted-foreground">Matrix note: {task.rationale}</div> : null}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant={task.urgent ? "destructive" : "secondary"}>Urgent</Badge>
                        <Badge variant={task.important ? "default" : "secondary"}>Important</Badge>
                      </div>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card className="rounded-[28px] border-0 shadow-sm">
              <CardHeader>
                <CardTitle className="text-base">Quick Add Task Or Reminder</CardTitle>
                <CardDescription>Capture it once, tag it to a project, then let Ollama sort the matrix.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Input
                  placeholder="Task or reminder title"
                  value={newTask.title || ""}
                  onChange={(event) => setNewTask((prev) => ({ ...prev, title: event.target.value }))}
                />
                <select
                  className="w-full rounded-2xl border px-3 py-2 text-sm"
                  value={newTask.project || ""}
                  onChange={(event) => setNewTask((prev) => ({ ...prev, project: event.target.value }))}
                >
                  <option value="">No project</option>
                  {projects.map((project) => (
                    <option key={project.title} value={project.title}>{project.title}</option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    type="date"
                    value={newTask.dueDate || ""}
                    onChange={(event) => setNewTask((prev) => ({ ...prev, dueDate: event.target.value }))}
                  />
                  <Input
                    type="datetime-local"
                    value={newTask.reminderAt || ""}
                    onChange={(event) => setNewTask((prev) => ({ ...prev, reminderAt: event.target.value }))}
                  />
                </div>
                <Input
                  placeholder="Notes or context"
                  value={newTask.notes || ""}
                  onChange={(event) => setNewTask((prev) => ({ ...prev, notes: event.target.value }))}
                />
                <Button className="w-full rounded-2xl" onClick={addNewTask}>Add task</Button>
                <Button variant="outline" className="w-full rounded-2xl" onClick={sortTasksByPriority}>Sort by priority</Button>
                <Button variant="outline" className="w-full rounded-2xl" onClick={archiveCompleted}>Archive completed</Button>
                <Button variant="outline" className="w-full rounded-2xl" onClick={() => void runOllamaMatrix()}>
                  {matrixBusy ? "Running Ollama..." : `Run Ollama Eisenhower (${matrixSource})`}
                </Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="calendar" className="mt-4">
          <Card className="rounded-[28px] border-0 shadow-sm">
            <CardHeader>
              <SectionHeader
                title="Calendar Summary"
                desc="One timeline for dinners, project deadlines, and high-priority tasks."
                action={<Button variant="outline" className="rounded-2xl" onClick={() => setCurrent("ask")}>Ask about this week</Button>}
              />
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 md:grid-cols-7">
                {planDates.map((entry, index) => (
                  <div key={entry.key} className="min-h-44 rounded-3xl border bg-muted/15 p-4">
                    <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">{entry.label}</div>
                    <div className="mt-3 rounded-2xl bg-background p-3">
                      <div className="text-xs text-muted-foreground">Dinner</div>
                      <div className="mt-1 text-sm font-medium">{entry.meal.name}</div>
                    </div>
                    {index < tasks.length ? (
                      <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 p-3">
                        <div className="text-xs text-amber-800">Task</div>
                        <div className="mt-1 text-sm">{tasks[index].title}</div>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>

              <div className="grid gap-4 md:grid-cols-[1.2fr_0.8fr]">
                <div className="rounded-3xl border p-5">
                  <div className="text-sm font-semibold">Upcoming project deadlines</div>
                  <div className="mt-4 space-y-3">
                    {projects.slice(0, 4).map((project) => (
                      <div key={project.title} className="flex items-center justify-between rounded-2xl bg-muted/40 p-3 text-sm">
                        <div>
                          <div className="font-medium">{project.title}</div>
                          <div className="text-muted-foreground">{project.status}</div>
                        </div>
                        <div className="text-xs text-muted-foreground">{project.targetDate}</div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="rounded-3xl border p-5">
                  <div className="text-sm font-semibold">This week at a glance</div>
                  <div className="mt-4 space-y-3 text-sm">
                    <div className="flex justify-between rounded-2xl bg-muted/40 p-3"><span>Dinners planned</span><span className="font-medium">{meals.length}</span></div>
                    <div className="flex justify-between rounded-2xl bg-muted/40 p-3"><span>Priority tasks</span><span className="font-medium">{urgentImportantCount}</span></div>
                    <div className="flex justify-between rounded-2xl bg-muted/40 p-3"><span>Active projects</span><span className="font-medium">{projectStatusCounts.active}</span></div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="projects" className="mt-4">
          <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
            <Card className="rounded-[28px] border-0 shadow-sm">
              <CardHeader>
                <SectionHeader
                  title="Personal projects"
                  desc="Track and manage your ongoing projects."
                />
              </CardHeader>
              <CardContent className="space-y-4">
                {projects.map((project, index) => (
                  <Card key={index} className="rounded-2xl">
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <h3 className="font-semibold">{project.title}</h3>
                          <p className="text-sm text-muted-foreground mt-1">{project.description}</p>
                          <div className="flex gap-4 mt-3 text-xs">
                            <span>Target: {project.targetDate}</span>
                            <Badge variant={project.status === "Active" || project.status === "In Progress" ? "default" : "secondary"}>{project.status}</Badge>
                            <Badge variant={project.priority === "High" ? "destructive" : project.priority === "Medium" ? "default" : "secondary"}>{project.priority}</Badge>
                            {project.estimatedCost > 0 && <span>Est. Cost: ${project.estimatedCost}</span>}
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </CardContent>
            </Card>

            <Card className="rounded-[28px] border-0 shadow-sm">
              <CardHeader>
                <CardTitle className="text-base">Add new project</CardTitle>
                <CardDescription>Create a new project to track.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Input
                  placeholder="Project title"
                  value={newProject.title}
                  onChange={(e) => setNewProject({ ...newProject, title: e.target.value })}
                />
                <Input
                  placeholder="Description"
                  value={newProject.description}
                  onChange={(e) => setNewProject({ ...newProject, description: e.target.value })}
                />
                <Input
                  type="date"
                  placeholder="Target date"
                  value={newProject.targetDate}
                  onChange={(e) => setNewProject({ ...newProject, targetDate: e.target.value })}
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    className="rounded-2xl border px-3 py-2 text-sm"
                    value={newProject.status}
                    onChange={(e) => setNewProject({ ...newProject, status: e.target.value })}
                  >
                    <option>Planning</option>
                    <option>In Progress</option>
                    <option>Active</option>
                    <option>Completed</option>
                  </select>
                  <select
                    className="rounded-2xl border px-3 py-2 text-sm"
                    value={newProject.priority}
                    onChange={(e) => setNewProject({ ...newProject, priority: e.target.value })}
                  >
                    <option>Low</option>
                    <option>Medium</option>
                    <option>High</option>
                  </select>
                </div>
                <Input
                  type="number"
                  placeholder="Estimated cost ($)"
                  value={newProject.estimatedCost || ""}
                  onChange={(e) => setNewProject({ ...newProject, estimatedCost: Number(e.target.value) })}
                />
                <Button className="w-full rounded-2xl" onClick={addProject}>Add project</Button>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="overview" className="mt-4">
          <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
            <Card className="rounded-[28px] border-0 shadow-sm">
              <CardHeader>
                <SectionHeader
                  title="Visual Overview"
                  desc="A compact visual summary of plans, projects, and pressure points."
                />
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 md:grid-cols-3">
                  <div className="rounded-3xl border p-4">
                    <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Meals</div>
                    <div className="mt-2 text-3xl font-semibold">{meals.length}</div>
                    <div className="mt-2 h-2 rounded-full bg-muted">
                      <div className="h-2 rounded-full bg-primary" style={{ width: `${Math.min(meals.length * 18, 100)}%` }} />
                    </div>
                  </div>
                  <div className="rounded-3xl border p-4">
                    <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Projects</div>
                    <div className="mt-2 text-3xl font-semibold">{projects.length}</div>
                    <div className="mt-2 h-2 rounded-full bg-muted">
                      <div className="h-2 rounded-full bg-emerald-500" style={{ width: `${Math.min(projectStatusCounts.active * 28, 100)}%` }} />
                    </div>
                  </div>
                  <div className="rounded-3xl border p-4">
                    <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Urgent tasks</div>
                    <div className="mt-2 text-3xl font-semibold">{tasks.filter((task) => task.urgent).length}</div>
                    <div className="mt-2 h-2 rounded-full bg-muted">
                      <div className="h-2 rounded-full bg-amber-500" style={{ width: `${Math.min(tasks.filter((task) => task.urgent).length * 24, 100)}%` }} />
                    </div>
                  </div>
                </div>

                <div className="rounded-3xl border p-5">
                  <div className="text-sm font-semibold">Project status mix</div>
                  <div className="mt-4 space-y-3">
                    {[
                      ["Active", projectStatusCounts.active, "bg-primary"],
                      ["Planning", projectStatusCounts.planning, "bg-amber-500"],
                      ["Completed", projectStatusCounts.completed, "bg-emerald-500"],
                    ].map(([label, count, color]) => (
                      <div key={label as string}>
                        <div className="mb-1 flex items-center justify-between text-sm">
                          <span>{label}</span>
                          <span>{count as number}</span>
                        </div>
                        <div className="h-3 rounded-full bg-muted">
                          <div className={`h-3 rounded-full ${color as string}`} style={{ width: `${projects.length ? ((count as number) / projects.length) * 100 : 0}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card className="rounded-[28px] border-0 shadow-sm">
              <CardHeader>
                <SectionHeader
                  title="Eisenhower Matrix"
                  desc={`Prioritize tasks by urgency and importance. Source: ${matrixSource}.`}
                  action={<Button variant="outline" className="rounded-2xl" onClick={() => void runOllamaMatrix()}>{matrixBusy ? "Sorting..." : "Re-run with Ollama"}</Button>}
                />
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4 h-96">
                <div className="border rounded-2xl p-4 bg-red-50">
                  <h3 className="font-semibold text-red-700 mb-3">Do First</h3>
                  <p className="text-sm text-red-600 mb-3">Urgent & Important</p>
                  <div className="space-y-2">
                    {tasks.filter(t => t.urgent && t.important).map(task => (
                      <div key={task.id} className="bg-white rounded-lg p-3 shadow-sm">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-red-500" />
                          <span className="text-sm">{task.title}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="border rounded-2xl p-4 bg-yellow-50">
                  <h3 className="font-semibold text-yellow-700 mb-3">Schedule</h3>
                  <p className="text-sm text-yellow-600 mb-3">Not Urgent & Important</p>
                  <div className="space-y-2">
                    {tasks.filter(t => !t.urgent && t.important).map(task => (
                      <div key={task.id} className="bg-white rounded-lg p-3 shadow-sm">
                        <div className="flex items-center gap-2">
                          <Clock3 className="h-4 w-4 text-yellow-500" />
                          <span className="text-sm">{task.title}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="border rounded-2xl p-4 bg-blue-50">
                  <h3 className="font-semibold text-blue-700 mb-3">Delegate</h3>
                  <p className="text-sm text-blue-600 mb-3">Urgent & Not Important</p>
                  <div className="space-y-2">
                    {tasks.filter(t => t.urgent && !t.important).map(task => (
                      <div key={task.id} className="bg-white rounded-lg p-3 shadow-sm">
                        <div className="flex items-center gap-2">
                          <ArrowRight className="h-4 w-4 text-blue-500" />
                          <span className="text-sm">{task.title}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="border rounded-2xl p-4 bg-gray-50">
                  <h3 className="font-semibold text-gray-700 mb-3">Delete</h3>
                  <p className="text-sm text-gray-600 mb-3">Not Urgent & Not Important</p>
                  <div className="space-y-2">
                    {tasks.filter(t => !t.urgent && !t.important).map(task => (
                      <div key={task.id} className="bg-white rounded-lg p-3 shadow-sm">
                        <div className="flex items-center gap-2">
                          <AlertTriangle className="h-4 w-4 text-gray-500" />
                          <span className="text-sm">{task.title}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function MemoryView({ onAddToMealPlan, onGenerateGroceryList, setCurrent }: { 
  onAddToMealPlan?: (recipeName: string) => void;
  onGenerateGroceryList?: (recipeName: string) => void;
  setCurrent?: (view: AppView) => void;
}) {
  type UploadStatus = 'uploading' | 'ready_review' | 'saved' | 'rejected' | 'error';
  type UploadedRecipe = {
    id: string;
    fileName: string;
    name: string;
    status: UploadStatus;
    timestamp: string;
    originalFile?: string;
    processedData?: RecipeDraft;
    error?: string;
    savedAt?: string;
  };

  const [uploadedRecipes, setUploadedRecipes] = useState<UploadedRecipe[]>([]);
  const [isDragOver, setIsDragOver] = useState(false);
  const [reviewQueue, setReviewQueue] = useState<ReviewableRecipe[]>([]);
  const [reviewingRecipeId, setReviewingRecipeId] = useState<string | null>(null);
  const [selectedRecipeId, setSelectedRecipeId] = useState<string | null>(null);

  const reviewingRecipe = reviewQueue.find((recipe) => recipe.id === reviewingRecipeId) ?? null;
  const readyCount = uploadedRecipes.filter((recipe) => recipe.status === 'ready_review').length;
  const savedCount = uploadedRecipes.filter((recipe) => recipe.status === 'saved').length;
  const failedCount = uploadedRecipes.filter((recipe) => recipe.status === 'error').length;
  const processingCount = uploadedRecipes.filter((recipe) => recipe.status === 'uploading').length;
  const selectedRecipe = uploadedRecipes.find((recipe) => recipe.id === selectedRecipeId && recipe.processedData);

  const openRecipeForReview = (recipeId: string) => {
    setReviewingRecipeId(recipeId);
  };

  const removeFromQueue = (recipeId: string) => {
    const currentIndex = reviewQueue.findIndex((recipe) => recipe.id === recipeId);
    const remaining = reviewQueue.filter((recipe) => recipe.id !== recipeId);
    setReviewQueue(remaining);
    setReviewingRecipeId(remaining[currentIndex]?.id ?? remaining[currentIndex - 1]?.id ?? remaining[0]?.id ?? null);
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files) {
      processFiles(files);
    }
  };

  const handleDrop = (event: React.DragEvent) => {
    event.preventDefault();
    setIsDragOver(false);
    const files = event.dataTransfer.files;
    if (files) {
      processFiles(files);
    }
  };

  const handleDragOver = (event: React.DragEvent) => {
    event.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (event: React.DragEvent) => {
    event.preventDefault();
    setIsDragOver(false);
  };

  const processFiles = async (files: FileList) => {
    const imageFiles = Array.from(files).filter(file => file.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      return;
    }

    // Add to UI state immediately for feedback
    const newRecipes = imageFiles.map(file => ({
      id: `upload_${Date.now()}_${file.name}`,
      fileName: file.name,
      name: file.name.replace(/\.[^/.]+$/, ''),
      status: 'uploading' as const,
      timestamp: new Date().toISOString(),
    }));
    setUploadedRecipes(prev => [...prev, ...newRecipes]);

    try {
      // Prepare form data for API
      const formData = new FormData();
      imageFiles.forEach(file => {
        formData.append('files', file);
      });

      // Call the API
      const response = await fetch('/api/upload-recipe', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Upload failed: ${response.statusText}`);
      }

      const result = await response.json();
      const processedRecipes = (result.recipes ?? []) as Array<ReviewableRecipe & { error?: string; status: string }>;
      const firstPending = processedRecipes.find((recipe) => recipe.status === 'pending_review');

      // Update UI with processed recipes and show review modal for each
      setUploadedRecipes(prev => prev.map(recipe => {
        const processed = processedRecipes.find((r) => r.name === recipe.name);
        if (processed) {
          if (processed.status === 'pending_review') {
            return {
              ...recipe,
              id: processed.id,
              name: processed.processedData?.name || processed.name,
              status: 'ready_review' as const,
              originalFile: processed.originalFile,
              processedData: processed.processedData,
            };
          }

          return {
            ...recipe,
            id: processed.id,
            status: 'error' as const,
            originalFile: processed.originalFile,
            error: processed.error || 'Processing failed',
          };
        }
        return recipe;
      }));

      const queuedRecipes = processedRecipes.filter((recipe) => recipe.status === 'pending_review');
      if (queuedRecipes.length > 0) {
        setReviewQueue((prev) => [...prev, ...queuedRecipes]);
        if (!reviewingRecipeId && firstPending) {
          setReviewingRecipeId(firstPending.id);
        }
      }

      console.log("Recipes processed successfully:", result);
    } catch (error) {
      console.error("Upload failed:", error);
      // Update UI to show error
      setUploadedRecipes(prev => prev.map(recipe =>
        newRecipes.some(nr => nr.id === recipe.id)
          ? { ...recipe, status: 'error' as const, error: (error as Error).message }
          : recipe
      ));
    }
  };

  const handleOpenRecipe = (recipeName: string) => {
    const recipe = uploadedRecipes.find((entry) => entry.name === recipeName && entry.status === "saved");
    setSelectedRecipeId(recipe?.id || null);
  };

  const handleAddToMealPlan = (recipeName: string) => {
    if (onAddToMealPlan) {
      onAddToMealPlan(recipeName);
      setCurrent?.("plans"); // Navigate to plans view
    }
  };

  const handleGenerateGroceryList = (recipeName: string) => {
    if (onGenerateGroceryList) {
      onGenerateGroceryList(recipeName);
      setCurrent?.("plans"); // Navigate to plans view
    }
  };

  const handleApproveRecipe = async (recipeId: string, recipeData: RecipeDraft) => {
    try {
      const response = await fetch('/api/approve-recipe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipeId,
          action: 'approve',
          recipeData
        })
      });

      if (response.ok) {
        console.log('Recipe approved and saved');
        const approvedRecipe = uploadedRecipes.find((recipe) => recipe.id === recipeId);
        setUploadedRecipes((prev) => prev.map((recipe) =>
          recipe.id === recipeId
            ? {
                ...recipe,
                name: recipeData.name,
                status: 'saved' as const,
                processedData: recipeData,
                savedAt: new Date().toISOString(),
              }
            : recipe
        ));

        // Clean up the temporary file
        if (approvedRecipe?.originalFile) {
          await fetch('/api/approve-recipe', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              recipeId,
              filePath: approvedRecipe.originalFile
            })
          });
        }

        removeFromQueue(recipeId);
      }
    } catch (error) {
      console.error('Error approving recipe:', error);
    }
  };

  const handleRejectRecipe = async (recipeId: string) => {
    try {
      const response = await fetch('/api/approve-recipe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipeId,
          action: 'reject'
        })
      });

      if (response.ok) {
        console.log('Recipe rejected');
        const rejectedRecipe = uploadedRecipes.find((recipe) => recipe.id === recipeId);
        setUploadedRecipes((prev) => prev.map((recipe) =>
          recipe.id === recipeId
            ? { ...recipe, status: 'rejected' as const }
            : recipe
        ));

        // Clean up the temporary file
        if (rejectedRecipe?.originalFile) {
          await fetch('/api/approve-recipe', {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              recipeId,
              filePath: rejectedRecipe.originalFile
            })
          });
        }

        removeFromQueue(recipeId);
      }
    } catch (error) {
      console.error('Error rejecting recipe:', error);
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
      <Card className="rounded-[28px] border-0 shadow-sm">
        <CardHeader>
          <SectionHeader title="Memory categories" desc="Editable, structured, and tied to source data." />
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border p-4 hover:bg-muted/50 transition-colors cursor-pointer">
            <ChefHat className="mb-3 h-5 w-5" />
            <div className="text-sm font-medium">Recipes</div>
            <div className="mt-1 text-xs text-muted-foreground">Structured memory with manual override.</div>
            <div className="mt-3">
              <label className="inline-flex items-center gap-2 px-3 py-1 text-xs bg-primary/10 text-primary rounded-full cursor-pointer hover:bg-primary/20 transition-colors">
                <Camera className="h-3 w-3" />
                Upload Recipe
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>
          <div className="rounded-2xl border p-4">
            <Receipt className="mb-3 h-5 w-5" />
            <div className="text-sm font-medium">Receipts</div>
            <div className="mt-1 text-xs text-muted-foreground">Structured memory with manual override.</div>
          </div>
          <div className="rounded-2xl border p-4">
            <ShoppingCart className="mb-3 h-5 w-5" />
            <div className="text-sm font-medium">Grocery</div>
            <div className="mt-1 text-xs text-muted-foreground">Structured memory with manual override.</div>
          </div>
          <div className="rounded-2xl border p-4">
            <ClipboardList className="mb-3 h-5 w-5" />
            <div className="text-sm font-medium">Vendors</div>
            <div className="mt-1 text-xs text-muted-foreground">Structured memory with manual override.</div>
          </div>
          <div className="rounded-2xl border p-4">
            <Hammer className="mb-3 h-5 w-5" />
            <div className="text-sm font-medium">Projects</div>
            <div className="mt-1 text-xs text-muted-foreground">Structured memory with manual override.</div>
          </div>
          <div className="rounded-2xl border p-4">
            <Sparkles className="mb-3 h-5 w-5" />
            <div className="text-sm font-medium">Preferences</div>
            <div className="mt-1 text-xs text-muted-foreground">Structured memory with manual override.</div>
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-[28px] border-0 shadow-sm">
        <CardHeader>
          <SectionHeader
            title="Recipes"
            desc="Upload screenshots, review OCR, and save clean recipe JSON into your library."
            action={
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-2xl border px-4 py-2 text-sm font-medium hover:bg-muted">
                <Camera className="h-4 w-4" />
                Add recipe photos
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            }
          />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="rounded-3xl border bg-muted/20 p-4">
              <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Ready To Save</div>
              <div className="mt-2 text-3xl font-semibold">{readyCount}</div>
              <p className="mt-1 text-sm text-muted-foreground">Recipes waiting for review and save.</p>
            </div>
            <div className="rounded-3xl border bg-muted/20 p-4">
              <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Saved</div>
              <div className="mt-2 text-3xl font-semibold">{savedCount}</div>
              <p className="mt-1 text-sm text-muted-foreground">Recipes already written to your library.</p>
            </div>
            <div className="rounded-3xl border bg-muted/20 p-4">
              <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Processing</div>
              <div className="mt-2 text-3xl font-semibold">{processingCount}</div>
              <p className="mt-1 text-sm text-muted-foreground">OCR is still working through these files.</p>
            </div>
            <div className="rounded-3xl border bg-muted/20 p-4">
              <div className="text-xs uppercase tracking-[0.18em] text-muted-foreground">Needs Attention</div>
              <div className="mt-2 text-3xl font-semibold">{failedCount}</div>
              <p className="mt-1 text-sm text-muted-foreground">Uploads that failed and may need a retry.</p>
            </div>
          </div>

          {readyCount > 0 && (
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-4">
              <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div>
                  <h4 className="text-sm font-semibold text-emerald-950">Recipes Are Ready To Review</h4>
                  <p className="mt-1 text-sm text-emerald-800">
                    Uploading is done, but these recipes are not saved until you review and click save.
                  </p>
                </div>
                <Button
                  onClick={() => {
                    if (reviewQueue[0]) {
                      openRecipeForReview(reviewQueue[0].id);
                    }
                  }}
                  className="rounded-2xl"
                >
                  Review Next Recipe
                </Button>
              </div>
            </div>
          )}

          <div
            className={`rounded-[28px] border-2 border-dashed p-8 text-center transition-colors ${
              isDragOver ? 'border-blue-500 bg-blue-50' : 'border-muted-foreground/25 bg-muted/10'
            }`}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
          >
            <Camera className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
            <p className="text-base font-medium">Drop recipe photos here</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Jarbis will extract the recipe, then pause for your review before anything gets saved.
            </p>
            <div className="mt-4">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-2xl bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90">
                <Camera className="h-4 w-4" />
                Choose Images
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">Supports PNG, JPG, JPEG, WebP, HEIC, and TIFF.</p>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Upload Workspace</h3>
              <span className="text-xs text-muted-foreground">
                {uploadedRecipes.length === 0 ? 'No recipe uploads yet' : `${uploadedRecipes.length} uploads tracked`}
              </span>
            </div>

            {selectedRecipe?.processedData && (
              <div className="rounded-3xl border bg-muted/15 p-5">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div>
                    <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Recipe Detail</div>
                    <div className="mt-2 text-xl font-semibold">{selectedRecipe.processedData.name}</div>
                    <div className="mt-1 text-sm text-muted-foreground">
                      {selectedRecipe.processedData.ingredients?.length || 0} ingredients • {selectedRecipe.processedData.steps?.length || 0} steps
                    </div>
                  </div>
                  <Button variant="outline" className="rounded-2xl" onClick={() => setSelectedRecipeId(null)}>
                    Close
                  </Button>
                </div>

                <div className="mt-4 grid gap-4 lg:grid-cols-2">
                  <div className="rounded-2xl border bg-background p-4">
                    <div className="text-sm font-semibold">Ingredients</div>
                    <div className="mt-3 space-y-2 text-sm">
                      {selectedRecipe.processedData.ingredients?.map((ingredient, index) => (
                        <div key={`${ingredient}-${index}`} className="rounded-xl bg-muted/40 px-3 py-2">
                          {ingredient}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-2xl border bg-background p-4">
                    <div className="text-sm font-semibold">Steps</div>
                    <div className="mt-3 space-y-2 text-sm">
                      {selectedRecipe.processedData.steps?.map((step, index) => (
                        <div key={`${index}-${step.slice(0, 12)}`} className="rounded-xl bg-muted/40 px-3 py-2">
                          <span className="font-medium">{index + 1}.</span> {step}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {uploadedRecipes.length === 0 ? (
              <div className="rounded-3xl border border-dashed p-6 text-sm text-muted-foreground">
                Upload a recipe image to start a review-and-save flow.
              </div>
            ) : (
              uploadedRecipes
                .slice()
                .reverse()
                .map((recipe) => (
                  <div key={recipe.id} className="rounded-3xl border p-4">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="font-medium">{recipe.name}</div>
                          <Badge
                            variant={
                              recipe.status === 'saved'
                                ? 'default'
                                : recipe.status === 'error'
                                  ? 'destructive'
                                  : recipe.status === 'ready_review'
                                    ? 'secondary'
                                    : 'outline'
                            }
                            className="rounded-full"
                          >
                            {recipe.status === 'uploading' && 'Processing'}
                            {recipe.status === 'ready_review' && 'Ready to review'}
                            {recipe.status === 'saved' && 'Saved'}
                            {recipe.status === 'rejected' && 'Rejected'}
                            {recipe.status === 'error' && 'Failed'}
                          </Badge>
                        </div>
                        <div className="mt-2 text-sm text-muted-foreground">
                          {recipe.status === 'ready_review' && 'Review the extracted recipe and click save.'}
                          {recipe.status === 'uploading' && 'OCR is extracting the recipe from the uploaded image.'}
                          {recipe.status === 'saved' && `Saved to your library${recipe.savedAt ? ` • ${new Date(recipe.savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}.`}
                          {recipe.status === 'rejected' && 'This upload was reviewed and not saved.'}
                          {recipe.status === 'error' && (recipe.error || 'Processing failed.')}
                        </div>
                        <div className="mt-1 text-xs text-muted-foreground">Original file: {recipe.fileName}</div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {recipe.status === 'ready_review' && (
                          <Button className="rounded-2xl" onClick={() => openRecipeForReview(recipe.id)}>
                            Review & Save
                          </Button>
                        )}
                        {recipe.status === 'saved' && (
                          <>
                            <Button variant="outline" size="sm" className="rounded-full" onClick={() => handleOpenRecipe(recipe.name)}>Open</Button>
                            <Button variant="outline" size="sm" className="rounded-full" onClick={() => handleAddToMealPlan(recipe.name)}>Add to meal plan</Button>
                            <Button variant="outline" size="sm" className="rounded-full" onClick={() => handleGenerateGroceryList(recipe.name)}>Generate grocery list</Button>
                          </>
                        )}
                        {recipe.status === 'error' && (
                          <Button variant="outline" className="rounded-2xl" onClick={() => setIsDragOver(true)}>
                            Upload replacement
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                ))
            )}
          </div>
        </CardContent>
      </Card>

      {reviewingRecipe && (
        <RecipeReviewModal
          key={reviewingRecipe.id}
          recipe={reviewingRecipe}
          onApprove={handleApproveRecipe}
          onReject={handleRejectRecipe}
          onClose={() => setReviewingRecipeId(null)}
          queuePosition={Math.max(reviewQueue.findIndex((recipe) => recipe.id === reviewingRecipe.id) + 1, 1)}
          queueTotal={reviewQueue.length}
        />
      )}
    </div>
  );
}

function ReceiptReviewView({ setCurrent }: { setCurrent: (value: AppView) => void }) {
  const [lineItems, setLineItems] = useState([
    { item: "Rotisserie chicken", price: "$4.99", category: "Grocery", confidence: "High", flag: "ready" },
    { item: "Paper towels", price: "$21.49", category: "Household", confidence: "High", flag: "ready" },
    { item: "Baby spinach", price: "$4.29", category: "Grocery", confidence: "Medium", flag: "review" },
    { item: "Socks 6-pack", price: "$14.99", category: "Clothes", confidence: "Low", flag: "review" },
    { item: "Instant savings", price: "-$5.00", category: "Discount", confidence: "High", flag: "ready" },
  ]);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [rotation, setRotation] = useState(0);

  const updateLineItem = (index: number, next: Partial<(typeof lineItems)[number]>) => {
    setLineItems((prev) => prev.map((line, lineIndex) => (lineIndex === index ? { ...line, ...next } : line)));
  };

  const linesNeedingReview = lineItems.filter((line) => line.flag === "review").length;

  return (
    <div className="grid gap-4 xl:grid-cols-[0.95fr_1.25fr_0.8fr]">
      <Card className="min-h-[72vh] rounded-[28px] border-0 shadow-sm">
        <CardHeader>
          <SectionHeader title="Receipt image" desc="Keep the source visible during manual review." />
        </CardHeader>
        <CardContent>
          <div className="flex min-h-[580px] flex-col rounded-[24px] border bg-muted/40 p-5">
            <div className="mx-auto w-full max-w-sm space-y-2 rounded-2xl border bg-background p-4 text-sm" style={{ transform: `scale(${zoomLevel}) rotate(${rotation}deg)`, transformOrigin: "top center" }}>
              <div className="text-center font-semibold">COSTCO WHOLESALE</div>
              <div className="text-center text-xs text-muted-foreground">
                03/21/2026 • East Lyme, CT
              </div>
              <div className="space-y-2 border-t pt-3 text-xs">
                <div className="flex justify-between"><span>ROTISSERIE CHICKEN</span><span>4.99</span></div>
                <div className="flex justify-between"><span>PAPER TOWELS</span><span>21.49</span></div>
                <div className="flex justify-between"><span>BABY SPINACH</span><span>4.29</span></div>
                <div className="flex justify-between"><span>SOCKS 6PK</span><span>14.99</span></div>
                <div className="flex justify-between"><span>INSTANT SAVINGS</span><span>-5.00</span></div>
              </div>
              <div className="flex justify-between border-t pt-3 text-sm font-medium">
                <span>TOTAL</span>
                <span>40.76</span>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Button variant="outline" className="rounded-2xl" onClick={() => setZoomLevel((prev) => (prev >= 1.35 ? 1 : prev + 0.1))}>Zoom</Button>
              <Button variant="outline" className="rounded-2xl" onClick={() => setRotation((prev) => (prev + 90) % 360)}>Rotate</Button>
              <Button variant="outline" className="rounded-2xl" onClick={() => setCurrent("memory")}>Replace image</Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="min-h-[72vh] rounded-[28px] border-0 shadow-sm">
        <CardHeader>
          <SectionHeader
            title="Extracted lines"
            desc="Edit line items before they become permanent memory or budget data."
            action={<Button className="rounded-2xl" onClick={() => setCurrent("tools")}>Apply approved lines</Button>}
          />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-[1.4fr_0.6fr_0.8fr_0.6fr] gap-3 px-3 text-xs text-muted-foreground">
            <div>Item</div>
            <div>Price</div>
            <div>Category</div>
            <div>Confidence</div>
          </div>

          <div className="space-y-3">
            {lineItems.map((line, index) => (
              <div
                key={`${line.item}-${index}`}
                className={`rounded-2xl border p-3 md:p-4 ${
                  line.flag === "review"
                    ? "border-amber-300 bg-amber-50/40 dark:bg-amber-950/10"
                    : ""
                }`}
              >
                <div className="grid gap-3 md:grid-cols-[1.4fr_0.6fr_0.8fr_0.6fr] md:items-start">
                  <div>
                    <Input value={line.item} onChange={(event) => updateLineItem(index, { item: event.target.value })} className="h-10 rounded-xl" />
                    <div className="mt-2 flex flex-wrap gap-2">
                      {line.flag === "review" ? (
                        <Badge className="rounded-full">Needs review</Badge>
                      ) : (
                        <Badge variant="secondary" className="rounded-full">Ready</Badge>
                      )}
                      <Badge variant="outline" className="rounded-full">Costco</Badge>
                    </div>
                  </div>

                  <Input value={line.price} onChange={(event) => updateLineItem(index, { price: event.target.value })} className="h-10 rounded-xl" />
                  <div className="flex h-10 items-center rounded-xl border bg-background px-3 text-sm">
                    {line.category}
                  </div>
                  <div className="flex h-10 items-center rounded-xl border bg-background px-3 text-sm">
                    {line.confidence}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" className="rounded-full" onClick={() => updateLineItem(index, { category: "Grocery", flag: "ready" })}>Mark grocery</Button>
                  <Button variant="outline" size="sm" className="rounded-full" onClick={() => updateLineItem(index, { category: "Non-grocery", flag: "ready" })}>Mark non-grocery</Button>
                  <Button variant="outline" size="sm" className="rounded-full" onClick={() => updateLineItem(index, { item: `${line.item} (split)` })}>Split quantity</Button>
                  <Button variant="outline" size="sm" className="rounded-full" onClick={() => updateLineItem(index, { item: `${line.item} • note added` })}>Add note</Button>
                  <Button variant="outline" size="sm" className="rounded-full" onClick={() => setLineItems((prev) => prev.filter((_, lineIndex) => lineIndex !== index))}>Delete line</Button>
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        <Card className="rounded-[28px] border-0 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Receipt summary</CardTitle>
            <CardDescription>Manual review should be fast and trustworthy.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between rounded-2xl bg-muted/50 p-4">
              <span>Store</span>
              <span className="font-medium">Costco</span>
            </div>
            <div className="flex justify-between rounded-2xl bg-muted/50 p-4">
              <span>Date</span>
              <span className="font-medium">Mar 21, 2026</span>
            </div>
            <div className="flex justify-between rounded-2xl bg-muted/50 p-4">
              <span>Total</span>
              <span className="font-medium">$40.76</span>
            </div>
            <div className="flex justify-between rounded-2xl bg-muted/50 p-4">
              <span>Lines needing review</span>
              <span className="font-medium">{linesNeedingReview}</span>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-[28px] border-0 shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">Review workflow</CardTitle>
            <CardDescription>Built around your Jarbis receipt rules.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex gap-3"><div className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs">1</div><div>Review extracted lines</div></div>
            <div className="flex gap-3"><div className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs">2</div><div>Tag grocery vs non-grocery</div></div>
            <div className="flex gap-3"><div className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs">3</div><div>Keep discounts as separate amounts</div></div>
            <div className="flex gap-3"><div className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs">4</div><div>Capture quantity when visible</div></div>
            <div className="flex gap-3"><div className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs">5</div><div>Save reviewed data and delete image later</div></div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ToolsView({ setCurrent }: { setCurrent: (value: AppView) => void }) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      {[
        ["Calendar sync", "calendar"],
        ["Gmail actions", "overview"],
        ["YNAB tools", "overview"],
        ["Receipt inbox", "review"],
        ["Project estimator", "plans"],
        ["Streaming search", "ask"],
        ["Vendor quote collector", "tools"],
        ["System status", "home"],
      ].map(([tool, target]) => (
        <Card key={tool} className="rounded-[28px] border-0 shadow-sm">
          <CardContent className="space-y-3 p-5">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-muted">
              <Wrench className="h-5 w-5" />
            </div>
            <div className="font-medium">{tool}</div>
            <div className="text-sm text-muted-foreground">
              Power-user tools should live here, not clutter the main workflow.
            </div>
            <Button variant="outline" className="w-full rounded-2xl" onClick={() => setCurrent(target as AppView)}>
              Open
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export default function JarbisUIBlueprintPrototype() {
  const [current, setCurrent] = useState<AppView>("home");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [meals, setMeals] = useState<Meal[]>([
    { name: "Chicken tacos", ingredients: ["Chicken breast", "Tortillas", "Cheese", "Lettuce", "Tomato"] },
    { name: "Soup + toast", ingredients: ["Vegetable soup", "Bread", "Butter"] },
    { name: "Gnocchi", ingredients: ["Potatoes", "Flour", "Egg", "Sauce"] },
    { name: "Leftovers", ingredients: ["Whatever is left"] },
    { name: "Savory pies", ingredients: ["Pastry", "Meat", "Vegetables", "Cheese"] }
  ]);

  const [projects, setProjects] = useState<Project[]>([
    {
      title: "Home Office Renovation",
      description: "Redesign and renovate the home office for better productivity",
      targetDate: "2026-04-15",
      status: "In Progress",
      priority: "High",
      estimatedCost: 5000
    },
    {
      title: "Garden Expansion",
      description: "Expand the vegetable garden and add fruit trees",
      targetDate: "2026-05-01",
      status: "Planning",
      priority: "Medium",
      estimatedCost: 2000
    },
    {
      title: "Fitness Routine",
      description: "Establish a consistent workout and nutrition plan",
      targetDate: "2026-03-30",
      status: "Active",
      priority: "High",
      estimatedCost: 0
    }
  ]);

  const [tasks, setTasks] = useState<Task[]>([
    { id: 1, title: "Review monthly budget", urgent: true, important: true, project: "Fitness Routine", dueDate: "2026-03-23", reminderAt: "2026-03-22T18:00", rationale: "Finance review is due soon and affects broader planning." },
    { id: 2, title: "Call dentist for appointment", urgent: true, important: false, project: "Home Office Renovation", dueDate: "2026-03-24", reminderAt: "2026-03-23T09:00", rationale: "Time-sensitive but not tied to a core project outcome." },
    { id: 3, title: "Plan weekend activities", urgent: false, important: true, project: "Garden Expansion", dueDate: "2026-03-27", notes: "Coordinate family and weather window." },
    { id: 4, title: "Clean out email inbox", urgent: false, important: false, dueDate: "2026-03-30" },
    { id: 5, title: "Research vacation destinations", urgent: false, important: true, project: "Garden Expansion", dueDate: "2026-04-02" },
    { id: 6, title: "Update software on computer", urgent: true, important: false, project: "Home Office Renovation", dueDate: "2026-03-23", reminderAt: "2026-03-22T20:00" }
  ]);

  const [newProject, setNewProject] = useState<Project>({
    title: "",
    description: "",
    targetDate: "",
    status: "Planning",
    priority: "Medium",
    estimatedCost: 0
  });

  const addProject = () => {
    if (newProject.title.trim()) {
      setProjects(prev => [...prev, { ...newProject, estimatedCost: Number(newProject.estimatedCost) }]);
      setNewProject({
        title: "",
        description: "",
        targetDate: "",
        status: "Planning",
        priority: "Medium",
        estimatedCost: 0
      });
    }
  };

  const handleAddToMealPlan = (recipeName: string) => {
    // For now, add a simple meal entry. In a real app, this would look up the recipe details
    const newMeal = {
      name: recipeName,
      ingredients: ["Recipe ingredients would be loaded here"] // TODO: Load actual recipe data
    };
    setMeals(prev => [...prev, newMeal]);
    console.log("Added to meal plan:", recipeName);
  };

  const handleGenerateGroceryList = (recipeName: string) => {
    // For now, just log. In a real app, this would generate a grocery list from recipe ingredients
    console.log("Generating grocery list for:", recipeName);
    // TODO: Implement grocery list generation
  };

  let page;
  if (current === "ask") page = <AskView setCurrent={setCurrent} />;
  else if (current === "plans" || current === "calendar" || current === "overview") {
    page = (
      <PlansView
        key={current}
        meals={meals}
        tasks={tasks}
        setTasks={setTasks}
        projects={projects}
        addProject={addProject}
        newProject={newProject}
        setNewProject={setNewProject}
        setCurrent={setCurrent}
        initialTab={current === "calendar" ? "calendar" : current === "overview" ? "overview" : "tasks"}
      />
    );
  }
  else if (current === "memory") page = <MemoryView onAddToMealPlan={handleAddToMealPlan} onGenerateGroceryList={handleGenerateGroceryList} setCurrent={setCurrent} />;
  else if (current === "review") page = <ReceiptReviewView setCurrent={setCurrent} />;
  else if (current === "tools") page = <ToolsView setCurrent={setCurrent} />;
  else page = <HomeView setCurrent={setCurrent} />;

  return (
    <div className="min-h-screen bg-muted/30 text-foreground">
      <div className="flex min-h-screen">
        <Sidebar
          current={current}
          setCurrent={setCurrent}
          mobileOpen={mobileOpen}
          setMobileOpen={setMobileOpen}
        />

        <div className="min-w-0 flex-1">
          <TopBar setMobileOpen={setMobileOpen} setCurrent={setCurrent} />
          <div className="mx-auto max-w-[1600px] px-4 py-4 lg:px-6 lg:py-6">
            <div className="space-y-6">{page}</div>
          </div>
        </div>
      </div>

      <div className="fixed bottom-4 left-1/2 z-20 w-[calc(100%-24px)] max-w-md -translate-x-1/2 lg:hidden">
        <Card className="rounded-[28px] border-0 shadow-lg">
          <CardContent className="grid grid-cols-6 gap-1 p-2">
            <button
              onClick={() => setCurrent("home")}
              className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] ${
                current === "home" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
              }`}
            >
              <Home className="h-4 w-4" />
              <span>Home</span>
            </button>

            <button
              onClick={() => setCurrent("ask")}
              className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] ${
                current === "ask" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
              }`}
            >
              <MessageSquare className="h-4 w-4" />
              <span>Ask</span>
            </button>

            <button
              onClick={() => setCurrent("plans")}
              className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] ${
                current === "plans" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
              }`}
            >
              <CalendarDays className="h-4 w-4" />
              <span>Plans</span>
            </button>

            <button
              onClick={() => setCurrent("memory")}
              className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] ${
                current === "memory" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
              }`}
            >
              <Database className="h-4 w-4" />
              <span>Memory</span>
            </button>

            <button
              onClick={() => setCurrent("review")}
              className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] ${
                current === "review" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
              }`}
            >
              <Receipt className="h-4 w-4" />
              <span>Review</span>
            </button>

            <button
              onClick={() => setCurrent("tools")}
              className={`flex flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] ${
                current === "tools" ? "bg-primary text-primary-foreground" : "text-muted-foreground"
              }`}
            >
              <Wrench className="h-4 w-4" />
              <span>Tools</span>
            </button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
