"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { apiFetch, jsonRequest } from "@/lib/api";
import type {
  NetWorthAccount,
  NetWorthAccountCategory,
  NetWorthDashboard,
} from "@/lib/types";

const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

const compactCurrencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});

const accountCategories: Array<{ value: NetWorthAccountCategory; label: string }> = [
  { value: "cash", label: "Cash" },
  { value: "investment", label: "Investment" },
  { value: "retirement", label: "Retirement" },
  { value: "real_estate", label: "Real estate" },
  { value: "vehicle", label: "Vehicle" },
  { value: "credit_card", label: "Credit card" },
  { value: "loan", label: "Loan" },
  { value: "mortgage", label: "Mortgage" },
  { value: "other", label: "Other" },
];

type NetWorthAccountDraft = {
  id: string;
  name: string;
  category: NetWorthAccountCategory;
  kind: NetWorthAccount["kind"];
  balance: string;
  source: NetWorthAccount["source"];
  note: string;
  lastUpdatedAt: string;
};

function createDraft(account?: NetWorthAccount, index = 0, kind: NetWorthAccount["kind"] = "asset"): NetWorthAccountDraft {
  return {
    id: account?.id || `draft_${Date.now()}_${index}`,
    name: account?.name || "",
    category: account?.category || (kind === "asset" ? "cash" : "credit_card"),
    kind: account?.kind || kind,
    balance: typeof account?.balance === "number" ? account.balance.toString() : "",
    source: "manual",
    note: account?.note || "",
    lastUpdatedAt: account?.lastUpdatedAt || "",
  };
}

function formatCurrency(value: number) {
  return currencyFormatter.format(value || 0);
}

function formatCompactCurrency(value: number) {
  return compactCurrencyFormatter.format(value || 0);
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
    : "Not saved yet";
}

function toPayload(drafts: NetWorthAccountDraft[]): NetWorthAccount[] {
  return drafts.map((draft) => ({
    id: draft.id,
    name: draft.name.trim(),
    category: draft.category,
    kind: draft.kind,
    balance: Number(draft.balance || 0),
    source: "manual",
    note: draft.note.trim(),
    lastUpdatedAt: draft.lastUpdatedAt,
  }));
}

export function NetWorthPanel({ initialDashboard }: { initialDashboard: NetWorthDashboard }) {
  const [dashboard, setDashboard] = useState(initialDashboard);
  const [drafts, setDrafts] = useState(initialDashboard.accounts.map((account, index) => createDraft(account, index)));
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error" | "neutral">("neutral");

  const currentSummary = useMemo(() => {
    const accounts = toPayload(drafts);
    const totalAssets = accounts
      .filter((account) => account.kind === "asset")
      .reduce((sum, account) => sum + Math.max(0, account.balance), 0);
    const totalLiabilities = accounts
      .filter((account) => account.kind === "liability")
      .reduce((sum, account) => sum + Math.max(0, account.balance), 0);
    return {
      totalAssets,
      totalLiabilities,
      netWorth: totalAssets - totalLiabilities,
    };
  }, [drafts]);

  function updateDraft(id: string, patch: Partial<NetWorthAccountDraft>) {
    setDrafts((current) => current.map((draft) => (draft.id === id ? { ...draft, ...patch } : draft)));
  }

  function addAccount(kind: NetWorthAccount["kind"]) {
    setDrafts((current) => [...current, createDraft(undefined, current.length, kind)]);
  }

  function removeAccount(id: string) {
    setDrafts((current) => current.filter((draft) => draft.id !== id));
  }

  async function saveNetWorth() {
    const invalid = drafts.find((draft) => !draft.name.trim() || Number.isNaN(Number(draft.balance)));
    if (invalid) {
      setMessage("Each account needs a name and numeric balance before saving.");
      setMessageTone("error");
      return;
    }

    try {
      setSaving(true);
      const refreshed = await apiFetch<NetWorthDashboard>("/api/net-worth", jsonRequest({ accounts: toPayload(drafts) }, { method: "PUT" }));
      setDashboard(refreshed);
      setDrafts(refreshed.accounts.map((account, index) => createDraft(account, index)));
      setMessage("Net worth updated. Oscar can now use the latest balances, and Creed stored a new snapshot.");
      setMessageTone("success");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save net worth.");
      setMessageTone("error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="rounded-3xl border-border bg-card/90">
      <CardHeader>
        <CardTitle className="text-xl">Net worth tracker</CardTitle>
        <CardDescription>Update assets and liabilities manually for now. Oscar uses these balances for planning, and Creed stores a timestamped history.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {message ? <FeedbackMessage tone={messageTone} message={message} /> : null}

        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-border bg-background p-4">
            <div className="text-sm font-medium">Current net worth</div>
            <div className="mt-2 text-2xl font-semibold">{formatCurrency(currentSummary.netWorth)}</div>
            <div className="mt-1 text-xs text-muted-foreground">Assets minus liabilities across your manual balances.</div>
          </div>
          <div className="rounded-2xl border border-border bg-background p-4">
            <div className="text-sm font-medium">Total assets</div>
            <div className="mt-2 text-2xl font-semibold text-emerald-700">{formatCurrency(currentSummary.totalAssets)}</div>
            <div className="mt-1 text-xs text-muted-foreground">Cash, investments, retirement, property, and other assets.</div>
          </div>
          <div className="rounded-2xl border border-border bg-background p-4">
            <div className="text-sm font-medium">Total liabilities</div>
            <div className="mt-2 text-2xl font-semibold text-rose-700">{formatCurrency(currentSummary.totalLiabilities)}</div>
            <div className="mt-1 text-xs text-muted-foreground">Credit cards, loans, mortgage balances, and other debts.</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button type="button" variant="outline" onClick={() => addAccount("asset")}>Add asset</Button>
          <Button type="button" variant="outline" onClick={() => addAccount("liability")}>Add liability</Button>
          <Button type="button" onClick={saveNetWorth} disabled={saving}>{saving ? "Saving..." : "Save net worth update"}</Button>
        </div>

        <div className="space-y-3">
          {drafts.length > 0 ? drafts.map((draft) => (
            <div key={draft.id} className="rounded-2xl border border-border bg-background p-4">
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
                <label className="space-y-2 text-sm xl:col-span-2">
                  <span className="font-medium">Account name</span>
                  <Input value={draft.name} onChange={(event) => updateDraft(draft.id, { name: event.target.value })} placeholder={draft.kind === "asset" ? "Brokerage account" : "Mortgage"} />
                </label>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Account type</span>
                  <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.category} onChange={(event) => updateDraft(draft.id, { category: event.target.value as NetWorthAccountCategory })}>
                    {accountCategories.map((category) => <option key={category.value} value={category.value}>{category.label}</option>)}
                  </select>
                </label>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Asset / liability</span>
                  <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={draft.kind} onChange={(event) => updateDraft(draft.id, { kind: event.target.value as NetWorthAccount["kind"], category: event.target.value === "liability" ? "credit_card" : "cash" })}>
                    <option value="asset">Asset</option>
                    <option value="liability">Liability</option>
                  </select>
                </label>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Current balance</span>
                  <Input type="number" step="0.01" value={draft.balance} onChange={(event) => updateDraft(draft.id, { balance: event.target.value })} placeholder="0" />
                </label>
                <div className="space-y-2 text-sm">
                  <span className="font-medium">Source</span>
                  <div className="flex h-10 items-center rounded-md border border-border bg-muted/30 px-3 text-sm text-muted-foreground">Manual for now</div>
                </div>
              </div>

              <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto]">
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Optional note</span>
                  <Textarea value={draft.note} onChange={(event) => updateDraft(draft.id, { note: event.target.value })} rows={2} placeholder="Anything you want Oscar to remember about this balance" />
                </label>
                <div className="flex flex-col justify-between gap-3">
                  <div className="rounded-2xl border border-border px-3 py-2 text-xs text-muted-foreground">
                    Last updated: {formatDateTime(draft.lastUpdatedAt)}
                  </div>
                  <Button type="button" variant="ghost" className="justify-start text-rose-600 hover:text-rose-700" onClick={() => removeAccount(draft.id)}>
                    Remove row
                  </Button>
                </div>
              </div>
            </div>
          )) : (
            <div className="rounded-2xl border border-dashed border-border bg-background px-4 py-8 text-sm text-muted-foreground">
              No accounts yet. Add an asset or liability to start tracking net worth.
            </div>
          )}
        </div>

        <div className="grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
          <div className="rounded-2xl border border-border bg-background p-4">
            <div className="text-sm font-medium text-foreground">Latest stored snapshot</div>
            {dashboard.snapshots[0] ? (
              <div className="mt-3 space-y-2 text-sm text-muted-foreground">
                <div>Saved: {formatDateTime(dashboard.snapshots[0].createdAt)}</div>
                <div>Net worth: {formatCurrency(dashboard.snapshots[0].summary.netWorth)}</div>
                <div>Assets: {formatCurrency(dashboard.snapshots[0].summary.totalAssets)}</div>
                <div>Liabilities: {formatCurrency(dashboard.snapshots[0].summary.totalLiabilities)}</div>
              </div>
            ) : (
              <div className="mt-3 text-sm text-muted-foreground">No saved snapshot yet. Your first save will create one.</div>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-background p-4">
            <div className="text-sm font-medium text-foreground">Snapshot history</div>
            <div className="mt-3 space-y-3">
              {dashboard.snapshots.length > 0 ? dashboard.snapshots.slice(0, 6).map((snapshot, index) => {
                const previous = dashboard.snapshots[index + 1];
                const delta = previous ? snapshot.summary.netWorth - previous.summary.netWorth : null;
                return (
                  <div key={snapshot.id} className="flex items-start justify-between gap-3 rounded-2xl border border-border px-3 py-3 text-sm">
                    <div>
                      <div className="font-medium text-foreground">{formatDateTime(snapshot.createdAt)}</div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        {snapshot.summary.assetCount} asset{snapshot.summary.assetCount === 1 ? "" : "s"} • {snapshot.summary.liabilityCount} liabilit{snapshot.summary.liabilityCount === 1 ? "y" : "ies"}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-medium text-foreground">{formatCompactCurrency(snapshot.summary.netWorth)}</div>
                      <div className={`mt-1 text-xs ${delta === null ? "text-muted-foreground" : delta >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
                        {delta === null ? "Baseline" : `${delta >= 0 ? "+" : ""}${formatCompactCurrency(delta)}`}
                      </div>
                    </div>
                  </div>
                );
              }) : (
                <div className="text-sm text-muted-foreground">Snapshot history will appear here after you save balances.</div>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
