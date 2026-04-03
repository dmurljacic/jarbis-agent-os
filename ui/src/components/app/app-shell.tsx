"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  CheckSquare,
  ChevronRight,
  Ellipsis,
  Home,
  Plus,
  Receipt,
  Sparkles,
  Wallet,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import { AssistantCommandBar } from "@/components/app/assistant-command-bar";
import { FocusModeProvider, useFocusMode } from "@/components/app/focus-mode-provider";
import { ModuleOwnershipPanel } from "@/components/app/module-ownership-panel";
import { Button } from "@/components/ui/button";
import {
  appNavItems,
  moduleNavItems,
  mobileMoreNavItems,
  mobilePrimaryNavItems,
  systemNavItems,
  toolNavItems,
} from "@/lib/nav";
import { findModuleDefinitionForPath } from "@/lib/module-registry";

function isPrototypeRoute(pathname: string) {
  return pathname.startsWith("/jarbis-ui");
}

function isLegacyRoute() {
  return false;
}

function isActivePath(pathname: string, href: string) {
  if (href === "/") {
    return pathname === "/";
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}

const mobileNavIcons = {
  "/": Home,
  "/tasks": CheckSquare,
  "/calendar": CalendarDays,
  "/money": Wallet,
} as const;

const primaryCreateActions = [
  {
    href: "/tasks?compose=quick_task",
    label: "Quick Task",
    detail: "Fast reminder or to-do",
  },
  {
    href: "/tasks?compose=project",
    label: "Project",
    detail: "Longer multi-step work",
  },
  {
    href: "/money",
    label: "Expense",
    detail: "Capture or review money",
  },
  {
    href: "/calendar",
    label: "Event",
    detail: "Add or review plans",
  },
];

function SidebarSection({
  title,
  items,
  pathname,
  currentModuleKey,
}: {
  title: string;
  items: typeof appNavItems;
  pathname: string;
  currentModuleKey?: string;
}) {
  return (
    <div className="space-y-2">
      <div className="px-2 text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">{title}</div>
      <div className="space-y-2">
        {items.map((item) => {
          const active = item.moduleKey ? item.moduleKey === currentModuleKey : isActivePath(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`block rounded-2xl border px-4 py-3 transition ${
                active
                  ? "border-primary/30 bg-primary/10 text-foreground"
                  : "border-transparent text-muted-foreground hover:border-border hover:bg-muted/70 hover:text-foreground"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="font-medium">{item.label}</div>
                {item.secondaryLabel ? (
                  <span className="rounded-full border border-border bg-background px-2 py-1 text-[11px] font-medium text-muted-foreground">
                    {item.secondaryLabel}
                  </span>
                ) : null}
              </div>
              <div className="mt-1 text-xs leading-5">{item.description}</div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

function AppShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const { focusMode, focusModeReady, toggleFocusMode } = useFocusMode();

  const currentNavItem = useMemo(
    () => appNavItems.find((item) => isActivePath(pathname, item.href)),
    [pathname],
  );
  const currentModule = useMemo(() => findModuleDefinitionForPath(pathname), [pathname]);

  if (isPrototypeRoute(pathname) || isLegacyRoute()) {
    return children;
  }

  return (
    <div className="app-surface min-h-dvh">
      <div className="mx-auto flex min-h-dvh w-full max-w-[1600px]">
        <aside className="sticky top-0 hidden h-screen w-72 shrink-0 border-r border-border bg-card/80 px-5 py-6 backdrop-blur lg:block">
          <div className="space-y-8">
            <div className="space-y-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-primary-foreground">
                <Sparkles className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-semibold">Jarbis</h1>
                <p className="text-sm text-muted-foreground">A calmer personal assistant for what matters next.</p>
              </div>
            </div>

            <SidebarSection title="Modules" items={moduleNavItems} pathname={pathname} currentModuleKey={currentModule?.key} />
            <SidebarSection title="Advanced tools" items={toolNavItems} pathname={pathname} currentModuleKey={currentModule?.key} />
            <SidebarSection title="System" items={systemNavItems} pathname={pathname} currentModuleKey={currentModule?.key} />
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur">
            <div className="safe-inline-padding safe-top-padding space-y-4 py-3 sm:py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
                    {currentModule?.label || currentNavItem?.label || "Jarbis"}
                  </div>
                  <div className="max-w-xl text-sm leading-6 text-foreground">
                    {pathname === "/"
                      ? "What do you want to do today?"
                      : currentNavItem?.description || currentModule?.description || "Your assistant workspace"}
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-2xl"
                  onClick={toggleFocusMode}
                >
                  {focusModeReady ? (focusMode ? "Focus on" : "Focus off") : "Today mode"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="hidden rounded-2xl lg:inline-flex"
                  onClick={() => setQuickCreateOpen((value) => !value)}
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Create
                </Button>
              </div>

              <AssistantCommandBar />

              {currentModule ? <ModuleOwnershipPanel module={currentModule} /> : null}
            </div>
          </header>

          <main className="safe-inline-padding pb-[calc(8rem+env(safe-area-inset-bottom))] pt-6 sm:pt-8 lg:pb-8">
            {children}
          </main>
        </div>
      </div>

      {moreOpen || quickCreateOpen ? (
        <button
          type="button"
          aria-label="Close menus"
          className="fixed inset-0 z-30 bg-black/20 lg:bg-black/10"
          onClick={() => {
            setMoreOpen(false);
            setQuickCreateOpen(false);
          }}
        />
      ) : null}

      {quickCreateOpen ? (
        <div className="fixed bottom-[calc(6.5rem+env(safe-area-inset-bottom))] right-4 z-40 w-[min(22rem,calc(100vw-2rem))] space-y-2">
          {primaryCreateActions.map((action) => (
            <Link
              key={action.label}
              href={action.href}
              onClick={() => setQuickCreateOpen(false)}
              className="block rounded-2xl border border-border bg-card/95 px-4 py-3 shadow-lg backdrop-blur transition hover:border-primary/30 hover:bg-primary/5"
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="font-medium">{action.label}</div>
                  <div className="text-sm text-muted-foreground">{action.detail}</div>
                </div>
                <ChevronRight className="h-4 w-4 text-muted-foreground" />
              </div>
            </Link>
          ))}
        </div>
      ) : null}

      {moreOpen ? (
        <div className="safe-bottom-padding fixed inset-x-0 bottom-0 z-40 rounded-t-[2rem] border border-border bg-card px-4 py-4 shadow-2xl lg:hidden">
          <div className="mx-auto max-w-lg space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-muted-foreground">More</div>
                <div className="text-lg font-semibold">Other spaces in Jarbis</div>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-border bg-background"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2">
              {mobileMoreNavItems.map((item) => {
                const active = item.moduleKey ? item.moduleKey === currentModule?.key : isActivePath(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMoreOpen(false)}
                    className={`block rounded-2xl border px-4 py-3 ${
                      active ? "border-primary/30 bg-primary/10" : "border-border bg-background"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="font-medium">{item.label}</div>
                      {item.secondaryLabel ? (
                        <span className="rounded-full border border-border bg-card px-2 py-1 text-[11px] text-muted-foreground">
                          {item.secondaryLabel}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">{item.description}</div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      <div className="safe-bottom-padding fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/96 backdrop-blur lg:hidden">
        <div className="grid grid-cols-5 gap-1 px-2 py-2">
          {mobilePrimaryNavItems.map((item) => {
            const Icon = mobileNavIcons[item.href as keyof typeof mobileNavIcons];
            const active = item.moduleKey ? item.moduleKey === currentModule?.key : isActivePath(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[4rem] flex-col items-center justify-center rounded-2xl px-2 py-2 text-xs ${
                  active ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground"
                }`}
              >
                <Icon className="mb-1 h-4 w-4" />
                {item.label}
              </Link>
            );
          })}

          <button
            type="button"
            onClick={() => setMoreOpen((value) => !value)}
            className={`flex min-h-[4rem] flex-col items-center justify-center rounded-2xl px-2 py-2 text-xs ${
              moreOpen ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground"
            }`}
          >
            <Ellipsis className="mb-1 h-4 w-4" />
            More
          </button>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setQuickCreateOpen((value) => !value)}
        className="fixed bottom-[calc(6.25rem+env(safe-area-inset-bottom))] right-4 z-40 inline-flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xl transition hover:bg-primary/90 lg:bottom-6"
        aria-label="Create new item"
      >
        {quickCreateOpen ? <X className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
      </button>

      <Link
        href="/chat"
        className="fixed bottom-[calc(6.25rem+env(safe-area-inset-bottom))] left-4 z-30 inline-flex h-12 items-center gap-2 rounded-full border border-border bg-card/95 px-4 text-sm font-medium shadow-sm backdrop-blur lg:hidden"
      >
        <Sparkles className="h-4 w-4 text-primary" />
        Ask
      </Link>

      <Link
        href="/money"
        className="fixed bottom-[calc(10.5rem+env(safe-area-inset-bottom))] left-4 z-30 hidden h-12 items-center gap-2 rounded-full border border-border bg-card/95 px-4 text-sm font-medium shadow-sm backdrop-blur lg:inline-flex"
      >
        <Receipt className="h-4 w-4 text-primary" />
        Check money
      </Link>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <FocusModeProvider>
      <AppShellInner>{children}</AppShellInner>
    </FocusModeProvider>
  );
}
