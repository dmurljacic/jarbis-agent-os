"use client";

import { useState } from "react";
import {
  buildCFOProjection,
  buildCFOSnapshot,
  createScenarioFromPreset,
  createDefaultAccount,
  createDefaultContributionPlanEntry,
  createDefaultContributionSourceMapping,
  createDefaultGoal,
  createDefaultHouseholdFinanceEvent,
  createDefaultPlanningEvent,
  createDefaultRecurringCashflowItem,
  createDefaultRetirementWithdrawalPlan,
  createDefaultScenario,
  createDefaultTransaction,
  getCFOScenarioPresetDefinitions,
  getContributionPlanPreview,
  getActiveScenario,
  getHousePurchasePreview,
  normalizeAssumptions,
} from "@/lib/cfo";
import { apiFetch, jsonRequest } from "@/lib/api";
import { EmptyState } from "@/components/app/empty-state";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { PageHeader } from "@/components/app/page-header";
import { ProjectionChart } from "@/components/cfo/projection-chart";
import { StatusBadge } from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type {
  CFOAssumptions,
  CFOContributionSourceMapping,
  CFOData,
  CFORecurringCashflowItem,
  CFOSyncFoundation,
  CFOScenario,
  ContributionPlanEntry,
  ContributionPlanCategory,
  FinancialAccount,
  FinancialAccountCategory,
  FinancialGoal,
  FinancialGoalFundingSource,
  FinancialGoalType,
  FinancialTransaction,
  FinancialPlanningEvent,
  HouseholdFinanceEvent,
  ScenarioComparisonSummary,
} from "@/lib/types";

const accountCategories: Array<{ value: FinancialAccountCategory; label: string }> = [
  { value: "checking", label: "Checking" },
  { value: "savings", label: "Savings" },
  { value: "brokerage", label: "Brokerage" },
  { value: "retirement", label: "Retirement" },
  { value: "credit_card", label: "Credit card" },
  { value: "loan", label: "Loan" },
  { value: "mortgage", label: "Mortgage" },
  { value: "crypto", label: "Crypto" },
  { value: "other", label: "Other" },
];

const fundingSources: Array<{ value: FinancialGoalFundingSource; label: string }> = [
  { value: "liquid_assets", label: "Liquid assets" },
  { value: "invested_assets", label: "Invested assets" },
  { value: "retirement_assets", label: "Retirement assets" },
  { value: "net_worth", label: "Net worth" },
];

const goalTypes: Array<{ value: FinancialGoalType; label: string }> = [
  { value: "custom", label: "Custom" },
  { value: "emergency_fund", label: "Emergency fund" },
  { value: "down_payment", label: "Down payment" },
  { value: "retirement", label: "Retirement" },
  { value: "debt_free", label: "Debt free" },
];

const comparisonColors = ["#7c5cff", "#d97706", "#0f766e", "#e11d48", "#2563eb"];
const recurringCashflowTypeOptions: Array<{ value: CFORecurringCashflowItem["type"]; label: string }> = [
  { value: "income", label: "Income" },
  { value: "expense", label: "Expense" },
];
const recurringCashflowCadenceOptions: Array<{ value: CFORecurringCashflowItem["cadence"]; label: string }> = [
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "yearly", label: "Yearly" },
];
const recurringCashflowTaxOptions: Array<{ value: CFORecurringCashflowItem["taxTreatment"]; label: string }> = [
  { value: "aftertax", label: "After-tax" },
  { value: "pretax", label: "Pre-tax" },
];
const contributionSourceOptions: Array<{ value: CFOContributionSourceMapping["sourceType"]; label: string }> = [
  { value: "taxable_savings", label: "Taxable savings" },
  { value: "retirement_employee", label: "Retirement contribution" },
  { value: "retirement_employer", label: "Employer retirement" },
  { value: "retirement_withdrawal", label: "Retirement withdrawals" },
];
const contributionCategoryOptions: Array<{ value: ContributionPlanCategory; label: string }> = [
  { value: "taxable_brokerage", label: "Taxable brokerage" },
  { value: "401k_employee", label: "401(k) employee" },
  { value: "employer_match", label: "Employer match" },
  { value: "ira", label: "IRA" },
  { value: "hsa", label: "HSA" },
  { value: "cash_reserve", label: "Cash reserve" },
  { value: "debt_paydown", label: "Debt paydown" },
  { value: "crypto", label: "Crypto" },
  { value: "other", label: "Other" },
];
const householdEventTypeOptions: Array<{ value: HouseholdFinanceEvent["eventType"]; label: string }> = [
  { value: "house_purchase", label: "House purchase" },
  { value: "child_expense", label: "Child expense" },
  { value: "tuition", label: "Tuition" },
  { value: "car_purchase", label: "Car purchase" },
  { value: "debt_payoff", label: "Debt payoff" },
  { value: "salary_increase", label: "Salary increase" },
  { value: "bonus", label: "Bonus" },
  { value: "inheritance", label: "Inheritance" },
  { value: "renovation", label: "Renovation" },
  { value: "relocation", label: "Relocation" },
  { value: "retirement", label: "Retirement" },
  { value: "custom", label: "Custom" },
];

type AccountDraft = {
  id?: string;
  name: string;
  accountType: FinancialAccount["accountType"];
  owner: string;
  institution: string;
  balance: string;
  category: FinancialAccountCategory;
  interestRate: string;
  notes: string;
  includeInNetWorth: boolean;
};

type ScenarioDraft = {
  id?: string;
  name: string;
  description: string;
};

type GoalDraft = {
  id?: string;
  name: string;
  targetAmount: string;
  targetYear: string;
  fundingSource: FinancialGoalFundingSource;
  goalType: FinancialGoalType;
  notes: string;
};

type TransactionDraft = {
  id?: string;
  date: string;
  description: string;
  amount: string;
  category: string;
  accountId: string;
  transactionType: FinancialTransaction["transactionType"];
  notes: string;
};

type ContributionPlanDraft = {
  id?: string;
  name: string;
  destinationType: string;
  destinationAccountId: string;
  amount: string;
  frequency: ContributionPlanEntry["frequency"];
  contributionCategory: ContributionPlanCategory;
  taxTreatment: "pretax" | "aftertax";
  employerContribution: boolean;
  startDate: string;
  endDate: string;
  notes: string;
};

type HouseholdEventDraft = {
  id?: string;
  title: string;
  eventType: HouseholdFinanceEvent["eventType"];
  eventYear: string;
  amount: string;
  category: string;
  projectionImpactType: HouseholdFinanceEvent["projectionImpactType"];
  notes: string;
  enabled: boolean;
};

function formatCurrency(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatPercent(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

function formatCompactDate(value: string) {
  if (!value) {
    return "—";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatNullableYear(value: number | null) {
  return value || "Not reached";
}

function formatDelta(value: number) {
  if (value === 0) {
    return "No change";
  }

  const prefix = value > 0 ? "+" : "-";
  return `${prefix}${formatCurrency(Math.abs(value))}`;
}

function formatSourceType(value: CFOContributionSourceMapping["sourceType"]) {
  return contributionSourceOptions.find((option) => option.value === value)?.label || value;
}

function getDataSourceBadgeStatus(syncState: string, sourceType: string) {
  if (sourceType === "manual") {
    return "manual" as const;
  }

  if (syncState === "connected") {
    return "synced" as const;
  }

  if (syncState === "needs_attention" || syncState === "error" || syncState === "stale") {
    return "watch" as const;
  }

  return "pending" as const;
}

function getJobBadgeStatus(status: string) {
  if (status === "success") {
    return "done" as const;
  }

  if (status === "error") {
    return "watch" as const;
  }

  if (status === "warning") {
    return "pending" as const;
  }

  return "manual" as const;
}

function getYearDeltaLabel(value: number | null, baseline: number | null, noun: string) {
  if (!value && !baseline) {
    return `${noun} not reached in either case`;
  }

  if (!value) {
    return `${noun} no longer reached`;
  }

  if (!baseline) {
    return `${noun} becomes reachable in ${value}`;
  }

  const difference = value - baseline;
  if (difference === 0) {
    return `${noun} stays in ${value}`;
  }

  return `${noun} ${Math.abs(difference)} year${Math.abs(difference) === 1 ? "" : "s"} ${difference < 0 ? "earlier" : "later"}`;
}

function getScenarioImpactSummary(
  summary: ScenarioComparisonSummary,
  baseline: ScenarioComparisonSummary | undefined,
) {
  if (!baseline || summary.scenarioId === baseline.scenarioId) {
    return "This is the baseline path you can compare every major decision against.";
  }

  const netWorthDelta = summary.projectedNetWorth - baseline.projectedNetWorth;
  const fiDelta = getYearDeltaLabel(summary.fiYear, baseline.fiYear, "FI");
  const debtDelta = getYearDeltaLabel(summary.debtFreeYear, baseline.debtFreeYear, "Debt freedom");
  const netWorthDirection =
    netWorthDelta === 0
      ? "lands about the same as base"
      : `${netWorthDelta > 0 ? "ends higher" : "ends lower"} by ${formatCurrency(Math.abs(netWorthDelta))}`;

  return `${summary.name} ${netWorthDirection}. ${fiDelta}. ${debtDelta}.`;
}

function getToolScenarioImpactSummary(
  assumptions: CFOAssumptions,
  contributionPreviewYear: number,
  contributionPreview: ReturnType<typeof getContributionPlanPreview>,
  housePreview: ReturnType<typeof getHousePurchasePreview>,
) {
  const impactLines: string[] = [];

  if (assumptions.contributionStopPlan.enabled) {
    impactLines.push(
      `Contribution changes start in ${assumptions.contributionStopPlan.stopYear} and affect ${assumptions.contributionStopPlan.scope === "all" ? "all savings flows" : assumptions.contributionStopPlan.scope === "taxable" ? "taxable savings only" : "retirement savings only"}.`,
    );
  }

  if (assumptions.savingsIncreasePlan.enabled) {
    impactLines.push(
      `Taxable savings start rising in ${assumptions.savingsIncreasePlan.startYear}, and by ${contributionPreviewYear} total yearly contributions are projected at ${formatCurrency(contributionPreview.taxableContribution + contributionPreview.retirementContribution + contributionPreview.employerContribution)}.`,
    );
  }

  if (assumptions.cryptoScenarioPlan.enabled) {
    impactLines.push(
      `Crypto is manually reshaped in ${assumptions.cryptoScenarioPlan.targetYear} using the ${assumptions.cryptoScenarioPlan.mode === "higher_growth" ? "higher-growth path" : assumptions.cryptoScenarioPlan.mode === "account_override" ? "account override" : "one-time step-up"} assumption.`,
    );
  }

  if (assumptions.housePurchasePlan.enabled) {
    impactLines.push(
      `A home purchase in ${assumptions.housePurchasePlan.purchaseYear} would need about ${formatCurrency(housePreview.upfrontCashRequired)} up front and change annual housing costs by ${formatCurrency(housePreview.netAnnualHousingChange)}.`,
    );
  }

  return impactLines.length > 0
    ? impactLines.join(" ")
    : "Turn on one of the major scenario tools to see a practical impact summary here.";
}

function isLiabilityCategory(category: FinancialAccountCategory) {
  return category === "credit_card" || category === "loan" || category === "mortgage";
}

function createAccountDraft(account?: FinancialAccount): AccountDraft {
  return {
    id: account?.id,
    name: account?.name || "",
    accountType: account?.accountType || "asset",
    owner: account?.owner || "Household",
    institution: account?.institution || "",
    balance: account ? String(account.balance) : "",
    category: account?.category || "checking",
    interestRate: account ? String(account.interestRate) : "0",
    notes: account?.notes || "",
    includeInNetWorth: account?.includeInNetWorth ?? true,
  };
}

function createScenarioDraft(scenario?: CFOScenario): ScenarioDraft {
  return {
    id: scenario?.id,
    name: scenario?.name || "",
    description: scenario?.description || "",
  };
}

function createGoalDraft(goal?: FinancialGoal): GoalDraft {
  return {
    id: goal?.id,
    name: goal?.name || "",
    targetAmount: goal ? String(goal.targetAmount) : "",
    targetYear: goal ? String(goal.targetYear) : String(new Date().getFullYear() + 5),
    fundingSource: goal?.fundingSource || "net_worth",
    goalType: goal?.goalType || "custom",
    notes: goal?.notes || "",
  };
}

function createTransactionDraft(transaction?: FinancialTransaction): TransactionDraft {
  return {
    id: transaction?.id,
    date: transaction?.date || new Date().toISOString().slice(0, 10),
    description: transaction?.description || "",
    amount: transaction ? String(transaction.amount) : "",
    category: transaction?.category || "Uncategorized",
    accountId: transaction?.accountId || "",
    transactionType: transaction?.transactionType || "expense",
    notes: transaction?.notes || "",
  };
}

function createContributionPlanDraft(entry?: ContributionPlanEntry): ContributionPlanDraft {
  return {
    id: entry?.id,
    name: entry?.name || "",
    destinationType: entry?.destinationType || "Brokerage",
    destinationAccountId: entry?.destinationAccountId || "",
    amount: entry ? String(entry.amount) : "",
    frequency: entry?.frequency || "monthly",
    contributionCategory: entry?.contributionCategory || "taxable_brokerage",
    taxTreatment: entry?.taxTreatment || "aftertax",
    employerContribution: entry?.employerContribution ?? false,
    startDate: entry?.startDate || new Date().toISOString().slice(0, 10),
    endDate: entry?.endDate || "",
    notes: entry?.notes || "",
  };
}

function createHouseholdEventDraft(event?: HouseholdFinanceEvent): HouseholdEventDraft {
  return {
    id: event?.id,
    title: event?.title || "",
    eventType: event?.eventType || "custom",
    eventYear: event ? String(event.eventYear) : String(new Date().getFullYear() + 1),
    amount: event?.amount !== undefined ? String(event.amount) : "",
    category: event?.category || "Household",
    projectionImpactType: event?.projectionImpactType || "cash",
    notes: event?.notes || "",
    enabled: event?.enabled ?? true,
  };
}

function parseNumericField(value: string) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function updateScenarioAssumption<K extends keyof CFOAssumptions>(
  scenario: CFOScenario,
  key: K,
  value: CFOAssumptions[K],
) {
  return {
    ...scenario,
    assumptions: {
      ...scenario.assumptions,
      [key]: value,
    },
  };
}

function updatePlanningEvent(
  scenario: CFOScenario,
  eventId: string,
  updater: (event: FinancialPlanningEvent) => FinancialPlanningEvent,
) {
  return {
    ...scenario,
    assumptions: {
      ...scenario.assumptions,
      planningEvents: scenario.assumptions.planningEvents.map((event) => (event.id === eventId ? updater(event) : event)),
    },
  };
}

function getScenarioProjectionMap(data: CFOData) {
  return data.scenarios.map((scenario) => ({
    scenario,
    rows: buildCFOProjection(data.accounts, scenario.assumptions, data.goals, data.contributionSourceMappings),
  }));
}

function getComparisonTone(summary: ScenarioComparisonSummary) {
  if (summary.fiYear && summary.debtFreeYear) {
    return "connected" as const;
  }

  if (summary.fiYear || summary.debtFreeYear) {
    return "pending" as const;
  }

  return "watch" as const;
}

function ProjectionSummary({
  title,
  value,
  detail,
}: {
  title: string;
  value: string;
  detail: string;
}) {
  return (
    <div className="rounded-2xl border border-border bg-background px-4 py-3">
      <div className="text-sm font-medium">{title}</div>
      <div className="mt-1 text-sm text-muted-foreground">{value}</div>
      <div className="mt-1 text-xs text-muted-foreground">{detail}</div>
    </div>
  );
}

function validateAssumptions(assumptions: CFOAssumptions) {
  if (assumptions.projectionStartYear < new Date().getFullYear()) {
    return "Projection start year should be this year or later.";
  }

  if (assumptions.projectionHorizonYears < 10 || assumptions.projectionHorizonYears > 30) {
    return "Projection horizon should stay between 10 and 30 years.";
  }

  if (assumptions.capitalGainsTaxRate < 0 || assumptions.capitalGainsTaxRate > 0.45) {
    return "Capital gains placeholder should stay between 0 and 0.45.";
  }

  if (assumptions.retirementWithdrawalTaxRate < 0 || assumptions.retirementWithdrawalTaxRate > 0.45) {
    return "Retirement withdrawal placeholder should stay between 0 and 0.45.";
  }

  if (assumptions.contributionStopPlan.reductionPercent < 0 || assumptions.contributionStopPlan.reductionPercent > 1) {
    return "Contribution change should be between 0 and 1.";
  }

  if (assumptions.savingsIncreasePlan.annualIncreaseRate < 0) {
    return "Savings increase should be zero or higher.";
  }

  if (assumptions.housePurchasePlan.useDownPaymentPercent && (assumptions.housePurchasePlan.downPaymentPercent < 0 || assumptions.housePurchasePlan.downPaymentPercent > 1)) {
    return "Down payment percent should be between 0 and 1.";
  }

  if (!assumptions.housePurchasePlan.useDownPaymentPercent && assumptions.housePurchasePlan.downPaymentAmount > assumptions.housePurchasePlan.homePrice) {
    return "Down payment amount should not be larger than the home price.";
  }

  if (assumptions.cryptoScenarioPlan.enabled && assumptions.cryptoScenarioPlan.targetValue < 0) {
    return "Crypto scenario value should be zero or higher.";
  }

  if (assumptions.retirementWithdrawalPlan.enabled && assumptions.retirementWithdrawalPlan.annualWithdrawalAmount < 0) {
    return "Retirement withdrawals should be zero or higher.";
  }

  for (const item of assumptions.recurringCashflows) {
    if (!item.title.trim()) {
      return "Each recurring income or expense needs a title.";
    }

    if (item.endYear !== null && item.endYear < item.startYear) {
      return `${item.title} cannot end before it starts.`;
    }
  }

  return null;
}

export function CFOPageClient({
  initialData,
  initialSyncFoundation,
}: {
  initialData: CFOData;
  initialSyncFoundation: CFOSyncFoundation;
}) {
  const [data, setData] = useState(initialData);
  const [message, setMessage] = useState("");
  const [messageTone, setMessageTone] = useState<"success" | "error" | "neutral">("neutral");
  const [saving, setSaving] = useState(false);
  const [accountDraft, setAccountDraft] = useState<AccountDraft>(createAccountDraft());
  const [scenarioDraft, setScenarioDraft] = useState<ScenarioDraft>(createScenarioDraft());
  const [goalDraft, setGoalDraft] = useState<GoalDraft>(createGoalDraft());
  const [transactionDraft, setTransactionDraft] = useState<TransactionDraft>(createTransactionDraft());
  const [contributionPlanDraft, setContributionPlanDraft] = useState<ContributionPlanDraft>(createContributionPlanDraft());
  const [householdEventDraft, setHouseholdEventDraft] = useState<HouseholdEventDraft>(createHouseholdEventDraft());

  const activeScenario = getActiveScenario(data);
  const snapshot = buildCFOSnapshot(data);
  const scenarioProjections = getScenarioProjectionMap(data);
  const activeProjection = scenarioProjections.find((item) => item.scenario.id === activeScenario.id)?.rows || [];
  const activeScenarioSummary = snapshot.scenarioSummaries.find((summary) => summary.scenarioId === activeScenario.id);
  const baseScenarioSummary = snapshot.scenarioSummaries.find((summary) => summary.name.toLowerCase() === "base case") || snapshot.scenarioSummaries[0];
  const monthlyPlan = snapshot.monthlyPlan;
  const comparisonSeries = scenarioProjections.map((item, index) => ({
    label: item.scenario.name,
    color: comparisonColors[index % comparisonColors.length],
    rows: item.rows,
  })).sort((left, right) => (left.label === activeScenario.name ? -1 : right.label === activeScenario.name ? 1 : 0)).slice(0, 4);
  const endingRow = activeProjection[activeProjection.length - 1];
  const contributionPreviewYear = Math.min(
    activeScenario.assumptions.projectionStartYear + 5,
    activeScenario.assumptions.projectionStartYear + activeScenario.assumptions.projectionHorizonYears,
  );
  const contributionPreview = getContributionPlanPreview(activeScenario.assumptions, contributionPreviewYear);
  const housePreview = getHousePurchasePreview(activeScenario.assumptions.housePurchasePlan);
  const scenarioImpactSummary = getScenarioImpactSummary(activeScenarioSummary || baseScenarioSummary, baseScenarioSummary);
  const toolImpactSummary = getToolScenarioImpactSummary(
    activeScenario.assumptions,
    contributionPreviewYear,
    contributionPreview,
    housePreview,
  );
  const recurringIncomeItems = activeScenario.assumptions.recurringCashflows.filter((item) => item.type === "income");
  const recurringExpenseItems = activeScenario.assumptions.recurringCashflows.filter((item) => item.type === "expense");
  const scenarioPresets = getCFOScenarioPresetDefinitions();

  async function persist(nextData: CFOData, successMessage: string) {
    try {
      setSaving(true);
      setMessage("");
      const saved = await apiFetch<CFOData>("/api/cfo", jsonRequest(nextData, { method: "PUT" }));
      setData(saved);
      setMessage(successMessage);
      setMessageTone("success");
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Failed to save CFO data.");
      setMessageTone("error");
      return false;
    } finally {
      setSaving(false);
    }
  }

  function updateActiveScenarioLocally(updater: (scenario: CFOScenario) => CFOScenario) {
    setData((current) => ({
      ...current,
      scenarios: current.scenarios.map((scenario) =>
        scenario.id === current.activeScenarioId ? updater(scenario) : scenario,
      ),
    }));
  }

  function updateRecurringCashflowItem(
    itemId: string,
    updater: (item: CFORecurringCashflowItem) => CFORecurringCashflowItem,
  ) {
    updateActiveScenarioLocally((scenario) =>
      updateScenarioAssumption(
        scenario,
        "recurringCashflows",
        scenario.assumptions.recurringCashflows.map((item) => (item.id === itemId ? updater(item) : item)),
      ),
    );
  }

  function updateContributionMappingLocally(
    mappingId: string,
    updater: (mapping: CFOContributionSourceMapping) => CFOContributionSourceMapping,
  ) {
    setData((current) => ({
      ...current,
      contributionSourceMappings: current.contributionSourceMappings.map((mapping) =>
        mapping.id === mappingId ? updater(mapping) : mapping,
      ),
    }));
  }

  async function saveContributionMappings() {
    await persist({ ...data }, "Contribution routing saved.");
  }

  async function saveAccount() {
    if (!accountDraft.name.trim()) {
      setMessage("Account name is required.");
      setMessageTone("error");
      return;
    }

    const balance = parseNumericField(accountDraft.balance);
    const interestRate = parseNumericField(accountDraft.interestRate);
    if (Number.isNaN(balance) || Number.isNaN(interestRate)) {
      setMessage("Balance and interest rate must be valid numbers.");
      setMessageTone("error");
      return;
    }

    const nextAccount: FinancialAccount = {
      id: accountDraft.id || createDefaultAccount().id,
      name: accountDraft.name.trim(),
      accountType: isLiabilityCategory(accountDraft.category) ? "liability" : accountDraft.accountType,
      owner: accountDraft.owner.trim() || "Household",
      institution: accountDraft.institution.trim(),
      balance: isLiabilityCategory(accountDraft.category) ? Math.abs(balance) : balance,
      category: accountDraft.category,
      interestRate: Math.max(0, interestRate),
      notes: accountDraft.notes.trim(),
      includeInNetWorth: accountDraft.includeInNetWorth,
      source: "manual",
      syncState: "manual",
      lastBalanceSyncAt: "",
      lastTransactionSyncAt: "",
      updatedAt: new Date().toISOString(),
    };

    const nextData = {
      ...data,
      accounts: accountDraft.id
        ? data.accounts.map((account) => (account.id === accountDraft.id ? nextAccount : account))
        : [nextAccount, ...data.accounts],
    };

    const saved = await persist(nextData, accountDraft.id ? "Account updated." : "Account added.");
    if (saved) {
      setAccountDraft(createAccountDraft());
    }
  }

  async function deleteAccount(id: string) {
    const confirmed = window.confirm("Delete this account?");
    if (!confirmed) {
      return;
    }

    const saved = await persist(
      { ...data, accounts: data.accounts.filter((account) => account.id !== id) },
      "Account deleted.",
    );

    if (saved && accountDraft.id === id) {
      setAccountDraft(createAccountDraft());
    }
  }

  async function saveScenario() {
    if (!scenarioDraft.name.trim()) {
      setMessage("Scenario name is required.");
      setMessageTone("error");
      return;
    }

    const existing = scenarioDraft.id ? data.scenarios.find((scenario) => scenario.id === scenarioDraft.id) : null;
    const scenario: CFOScenario = {
      id: existing?.id || createDefaultScenario(scenarioDraft.name, scenarioDraft.description, activeScenario.assumptions).id,
      name: scenarioDraft.name.trim(),
      description: scenarioDraft.description.trim(),
      assumptions: normalizeAssumptions(existing?.assumptions || activeScenario.assumptions),
      updatedAt: new Date().toISOString(),
    };

    const nextData = {
      ...data,
      activeScenarioId: scenario.id,
      scenarios: existing
        ? data.scenarios.map((item) => (item.id === scenario.id ? scenario : item))
        : [...data.scenarios, scenario],
    };

    const saved = await persist(nextData, existing ? "Scenario updated." : "Scenario created.");
    if (saved) {
      setScenarioDraft(createScenarioDraft());
    }
  }

  async function duplicateScenario(id: string) {
    const source = data.scenarios.find((scenario) => scenario.id === id);
    if (!source) {
      return;
    }

    const duplicate = createDefaultScenario(`${source.name} Copy`, source.description, source.assumptions);
    await persist(
      {
        ...data,
        activeScenarioId: duplicate.id,
        scenarios: [...data.scenarios, duplicate],
      },
      "Scenario duplicated.",
    );
  }

  async function addPresetScenario(presetKey: string) {
    const presetScenario = createScenarioFromPreset(presetKey);
    await persist(
      {
        ...data,
        activeScenarioId: presetScenario.id,
        scenarios: [...data.scenarios, presetScenario],
      },
      `${presetScenario.name} preset added.`,
    );
  }

  async function deleteScenario(id: string) {
    if (data.scenarios.length <= 1) {
      setMessage("At least one scenario is required.");
      setMessageTone("error");
      return;
    }

    const confirmed = window.confirm("Delete this scenario?");
    if (!confirmed) {
      return;
    }

    const remaining = data.scenarios.filter((scenario) => scenario.id !== id);
    const saved = await persist(
      {
        ...data,
        scenarios: remaining,
        activeScenarioId: data.activeScenarioId === id ? remaining[0].id : data.activeScenarioId,
      },
      "Scenario deleted.",
    );

    if (saved && scenarioDraft.id === id) {
      setScenarioDraft(createScenarioDraft());
    }
  }

  async function saveAssumptions() {
    const validationError = validateAssumptions(activeScenario.assumptions);
    if (validationError) {
      setMessage(validationError);
      setMessageTone("error");
      return;
    }

    await persist(
      {
        ...data,
        scenarios: data.scenarios.map((scenario) =>
          scenario.id === activeScenario.id
            ? {
                ...scenario,
                assumptions: normalizeAssumptions(scenario.assumptions),
                updatedAt: new Date().toISOString(),
              }
            : scenario,
        ),
      },
      `Saved assumptions for ${activeScenario.name}.`,
    );
  }

  async function saveGoal() {
    if (!goalDraft.name.trim()) {
      setMessage("Goal name is required.");
      setMessageTone("error");
      return;
    }

    const targetAmount = parseNumericField(goalDraft.targetAmount);
    const targetYear = parseNumericField(goalDraft.targetYear);
    if (Number.isNaN(targetAmount) || Number.isNaN(targetYear)) {
      setMessage("Goal target amount and year must be valid numbers.");
      setMessageTone("error");
      return;
    }

    const goal: FinancialGoal = {
      id: goalDraft.id || createDefaultGoal().id,
      name: goalDraft.name.trim(),
      targetAmount,
      targetYear: Math.round(targetYear),
      fundingSource: goalDraft.fundingSource,
      goalType: goalDraft.goalType,
      notes: goalDraft.notes.trim(),
    };

    const nextData = {
      ...data,
      goals: goalDraft.id ? data.goals.map((item) => (item.id === goal.id ? goal : item)) : [...data.goals, goal],
    };

    const saved = await persist(nextData, goalDraft.id ? "Goal updated." : "Goal added.");
    if (saved) {
      setGoalDraft(createGoalDraft());
    }
  }

  async function deleteGoal(id: string) {
    const confirmed = window.confirm("Delete this goal?");
    if (!confirmed) {
      return;
    }

    const saved = await persist({ ...data, goals: data.goals.filter((goal) => goal.id !== id) }, "Goal deleted.");
    if (saved && goalDraft.id === id) {
      setGoalDraft(createGoalDraft());
    }
  }

  async function saveTransaction() {
    if (!transactionDraft.description.trim()) {
      setMessage("Transaction description is required.");
      setMessageTone("error");
      return;
    }

    const amount = parseNumericField(transactionDraft.amount);
    if (Number.isNaN(amount)) {
      setMessage("Transaction amount must be a valid number.");
      setMessageTone("error");
      return;
    }

    const transaction: FinancialTransaction = {
      id: transactionDraft.id || createDefaultTransaction().id,
      date: transactionDraft.date,
      description: transactionDraft.description.trim(),
      amount: Math.abs(amount),
      category: transactionDraft.category.trim() || "Uncategorized",
      accountId: transactionDraft.accountId || undefined,
      transactionType: transactionDraft.transactionType,
      sourceType: "manual",
      notes: transactionDraft.notes.trim(),
      tags: [],
    };

    const nextData = {
      ...data,
      transactions: transactionDraft.id
        ? data.transactions.map((item) => (item.id === transaction.id ? transaction : item))
        : [transaction, ...data.transactions],
    };

    const saved = await persist(nextData, transactionDraft.id ? "Transaction updated." : "Transaction added.");
    if (saved) {
      setTransactionDraft(createTransactionDraft());
    }
  }

  async function deleteTransaction(id: string) {
    const saved = await persist(
      { ...data, transactions: data.transactions.filter((transaction) => transaction.id !== id) },
      "Transaction deleted.",
    );
    if (saved && transactionDraft.id === id) {
      setTransactionDraft(createTransactionDraft());
    }
  }

  async function saveContributionPlan() {
    if (!contributionPlanDraft.name.trim()) {
      setMessage("Contribution plan name is required.");
      setMessageTone("error");
      return;
    }

    const amount = parseNumericField(contributionPlanDraft.amount);
    if (Number.isNaN(amount)) {
      setMessage("Contribution amount must be a valid number.");
      setMessageTone("error");
      return;
    }

    const entry: ContributionPlanEntry = {
      id: contributionPlanDraft.id || createDefaultContributionPlanEntry().id,
      name: contributionPlanDraft.name.trim(),
      destinationType: contributionPlanDraft.destinationType.trim() || "Other",
      destinationAccountId: contributionPlanDraft.destinationAccountId || undefined,
      amount: Math.abs(amount),
      frequency: contributionPlanDraft.frequency,
      contributionCategory: contributionPlanDraft.contributionCategory,
      taxTreatment: contributionPlanDraft.taxTreatment,
      employerContribution: contributionPlanDraft.employerContribution,
      startDate: contributionPlanDraft.startDate,
      endDate: contributionPlanDraft.endDate || undefined,
      notes: contributionPlanDraft.notes.trim(),
    };

    const nextData = {
      ...data,
      contributionPlans: contributionPlanDraft.id
        ? data.contributionPlans.map((item) => (item.id === entry.id ? entry : item))
        : [entry, ...data.contributionPlans],
    };

    const saved = await persist(nextData, contributionPlanDraft.id ? "Contribution plan updated." : "Contribution plan added.");
    if (saved) {
      setContributionPlanDraft(createContributionPlanDraft());
    }
  }

  async function deleteContributionPlan(id: string) {
    const saved = await persist(
      { ...data, contributionPlans: data.contributionPlans.filter((plan) => plan.id !== id) },
      "Contribution plan deleted.",
    );
    if (saved && contributionPlanDraft.id === id) {
      setContributionPlanDraft(createContributionPlanDraft());
    }
  }

  async function saveHouseholdEvent() {
    if (!householdEventDraft.title.trim()) {
      setMessage("Household event title is required.");
      setMessageTone("error");
      return;
    }

    const year = parseNumericField(householdEventDraft.eventYear);
    if (Number.isNaN(year)) {
      setMessage("Household event year must be a valid number.");
      setMessageTone("error");
      return;
    }

    const amount =
      householdEventDraft.amount.trim().length > 0 ? parseNumericField(householdEventDraft.amount) : undefined;
    if (householdEventDraft.amount.trim().length > 0 && amount !== undefined && Number.isNaN(amount)) {
      setMessage("Household event amount must be a valid number.");
      setMessageTone("error");
      return;
    }

    const event: HouseholdFinanceEvent = {
      id: householdEventDraft.id || createDefaultHouseholdFinanceEvent().id,
      title: householdEventDraft.title.trim(),
      eventType: householdEventDraft.eventType,
      eventYear: Math.round(year),
      category: householdEventDraft.category.trim() || "Household",
      projectionImpactType: householdEventDraft.projectionImpactType,
      amount,
      notes: householdEventDraft.notes.trim(),
      enabled: householdEventDraft.enabled,
      sourceType: "manual",
    };

    const nextData = {
      ...data,
      householdFinanceEvents: householdEventDraft.id
        ? data.householdFinanceEvents.map((item) => (item.id === event.id ? event : item))
        : [event, ...data.householdFinanceEvents],
    };

    const saved = await persist(nextData, householdEventDraft.id ? "Household event updated." : "Household event added.");
    if (saved) {
      setHouseholdEventDraft(createHouseholdEventDraft());
    }
  }

  async function deleteHouseholdEvent(id: string) {
    const saved = await persist(
      { ...data, householdFinanceEvents: data.householdFinanceEvents.filter((event) => event.id !== id) },
      "Household event deleted.",
    );
    if (saved && householdEventDraft.id === id) {
      setHouseholdEventDraft(createHouseholdEventDraft());
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="CFO"
        title="Financial planning cockpit"
        description="Test major life decisions, compare scenarios, and keep the math transparent enough to trust when you ask what changes your future the most."
        actions={
          <Button onClick={() => void persist(data, "CFO plan saved.")} disabled={saving}>
            {saving ? "Saving..." : "Save all changes"}
          </Button>
        }
      />

      {message ? <FeedbackMessage tone={messageTone} message={message} /> : null}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-6">
        {[
          { label: "Net worth", value: formatCurrency(snapshot.totalNetWorth), detail: "Included assets minus liabilities" },
          { label: "Assets", value: formatCurrency(snapshot.totalAssets), detail: "Current tracked assets" },
          { label: "Liabilities", value: formatCurrency(snapshot.totalLiabilities), detail: "Debt balances in the plan" },
          { label: "Monthly plan", value: formatCurrency(monthlyPlan.plannedMonthlyNet), detail: monthlyPlan.plannedMonthlyNet >= 0 ? "Planned monthly surplus after recurring items" : "Current assumptions run cash-flow negative" },
          { label: "Monthly savings", value: formatCurrency(snapshot.monthlySavingsEstimate), detail: snapshot.monthlySavingsEstimate >= 0 ? "Planned monthly surplus after savings and debt paydown" : "Current assumptions run cash-flow negative" },
          { label: "FI progress", value: formatPercent(snapshot.fiProgress), detail: "Against the inflation-adjusted FI target" },
          { label: "Routing rules", value: String(snapshot.contributionMappingCount), detail: "Contribution and withdrawal destination mappings" },
        ].map((metric) => (
          <Card key={metric.label} className="rounded-3xl border-border bg-card/90">
            <CardHeader className="pb-3">
              <CardDescription>{metric.label}</CardDescription>
              <CardTitle className="text-3xl">{metric.value}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">{metric.detail}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.95fr_1.05fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Advisor summary</CardTitle>
            <CardDescription>Short plain-English takeaways based on the current plan, current balances, and the scenarios you have modeled.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {snapshot.planningInsights.length > 0 ? (
              <div className="space-y-3">
                {snapshot.planningInsights.map((insight) => (
                  <div key={insight.id} className="rounded-2xl border border-border bg-background p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-foreground">{insight.title}</h3>
                      <StatusBadge status={insight.tone === "positive" ? "on_track" : insight.tone === "watch" ? "watch" : "pending"} />
                    </div>
                    <p className="mt-2 text-sm text-muted-foreground">{insight.detail}</p>
                    <p className="mt-2 text-xs uppercase tracking-wide text-muted-foreground">{insight.sourceLabel}</p>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No advisor summaries yet" detail="Add more balances, scenarios, or household events to generate more useful planning takeaways." />
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Data sources and sync trust</CardTitle>
            <CardDescription>See which records are manual, which are import-ready, and which items may need review before live syncs are introduced.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <ProjectionSummary title="Manual accounts" value={String(snapshot.manualAccountCount)} detail="Locally maintained accounts" />
              <ProjectionSummary title="Synced-ready accounts" value={String(snapshot.syncedAccountCount)} detail="Imported or provider-linked records" />
              <ProjectionSummary title="Possible duplicates" value={String(snapshot.reconciliationSummary.duplicateCandidates.length)} detail="Accounts that may refer to the same thing" />
              <ProjectionSummary title="Recent jobs" value={String(snapshot.syncJobSummary.recentJobs.length)} detail="Import or sync job records kept for trust and debugging" />
            </div>

            {snapshot.reconciliationSummary.accounts.length > 0 ? (
              <div className="space-y-3">
                {snapshot.reconciliationSummary.accounts.slice(0, 6).map((account) => (
                  <div key={account.accountId} className="rounded-2xl border border-border bg-background p-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-foreground">{account.name}</h3>
                          <StatusBadge status={getDataSourceBadgeStatus(account.syncState, account.sourceType)} />
                          <StatusBadge status={account.reconciliationStatus === "matched" ? "on_track" : account.reconciliationStatus === "duplicate" || account.reconciliationStatus === "conflict" ? "watch" : "pending"} />
                        </div>
                        <div className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
                          <span>Source: {account.sourceType}</span>
                          <span>Source of truth: {account.sourceOfTruth.replace("_", " ")}</span>
                          <span>Editable locally: {account.editableLocally ? "Yes" : "No"}</span>
                          <span>Last sync: {formatCompactDate(account.lastSyncedAt)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No accounts to reconcile yet" detail="Once you add imported or synced accounts, this section will help you review source-of-truth status and likely matches." />
            )}

            {snapshot.syncJobSummary.recentJobs.length > 0 ? (
              <div className="rounded-2xl border border-border bg-background p-4">
                <h3 className="font-semibold text-foreground">Recent import and sync jobs</h3>
                <div className="mt-3 space-y-3">
                  {snapshot.syncJobSummary.recentJobs.map((job) => (
                    <div key={job.id} className="flex flex-col gap-2 border-t border-border pt-3 first:border-t-0 first:pt-0 md:flex-row md:items-start md:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground">{job.jobType.replace("_", " ")}</span>
                          <StatusBadge status={getJobBadgeStatus(job.status)} />
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {job.provider.toUpperCase()} • {job.itemCount} items • started {formatCompactDate(job.startedAt)}
                        </p>
                        {job.notes ? <p className="text-sm text-muted-foreground">{job.notes}</p> : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.02fr_0.98fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Cashflow and category rollups</CardTitle>
            <CardDescription>See where money is coming in, where it is going out, and which categories matter most without turning CFO into a bookkeeping ledger.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <ProjectionSummary title="Avg monthly inflow" value={formatCurrency(snapshot.transactionSummary.monthly.at(-1)?.inflow || 0)} detail="Latest tracked month" />
              <ProjectionSummary title="Avg monthly outflow" value={formatCurrency(snapshot.transactionSummary.monthly.at(-1)?.outflow || 0)} detail="Latest tracked month" />
              <ProjectionSummary title="Cashflow coverage" value={String(snapshot.cashflowCoverageMonths)} detail="Months with summarized activity" />
              <ProjectionSummary title="Top expense category" value={snapshot.transactionSummary.topExpenseCategories[0]?.category || "—"} detail={snapshot.transactionSummary.topExpenseCategories[0] ? formatCurrency(snapshot.transactionSummary.topExpenseCategories[0].total) : "No expense data yet"} />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-border bg-background p-4">
                <h3 className="font-semibold text-foreground">Top expense categories</h3>
                <div className="mt-3 space-y-2">
                  {snapshot.transactionSummary.topExpenseCategories.slice(0, 5).map((item) => (
                    <div key={`${item.periodKey}-${item.category}`} className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">{item.category}</span>
                      <span className="font-medium">{formatCurrency(item.total)}</span>
                    </div>
                  ))}
                  {snapshot.transactionSummary.topExpenseCategories.length === 0 ? <p className="text-sm text-muted-foreground">No expense rollups yet.</p> : null}
                </div>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4">
                <h3 className="font-semibold text-foreground">Top income categories</h3>
                <div className="mt-3 space-y-2">
                  {snapshot.transactionSummary.topIncomeCategories.slice(0, 5).map((item) => (
                    <div key={`${item.periodKey}-${item.category}`} className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">{item.category}</span>
                      <span className="font-medium">{formatCurrency(item.total)}</span>
                    </div>
                  ))}
                  {snapshot.transactionSummary.topIncomeCategories.length === 0 ? <p className="text-sm text-muted-foreground">No income rollups yet.</p> : null}
                </div>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Date</span>
                <Input type="date" value={transactionDraft.date} onChange={(event) => setTransactionDraft({ ...transactionDraft, date: event.target.value })} />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Description</span>
                <Input value={transactionDraft.description} onChange={(event) => setTransactionDraft({ ...transactionDraft, description: event.target.value })} placeholder="Paycheck" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Amount</span>
                <Input type="number" value={transactionDraft.amount} onChange={(event) => setTransactionDraft({ ...transactionDraft, amount: event.target.value })} />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Type</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={transactionDraft.transactionType} onChange={(event) => setTransactionDraft({ ...transactionDraft, transactionType: event.target.value as FinancialTransaction["transactionType"] })}>
                  <option value="income">Income</option>
                  <option value="expense">Expense</option>
                  <option value="transfer">Transfer</option>
                  <option value="adjustment">Adjustment</option>
                </select>
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Category</span>
                <Input value={transactionDraft.category} onChange={(event) => setTransactionDraft({ ...transactionDraft, category: event.target.value })} placeholder="Housing" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Account</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={transactionDraft.accountId} onChange={(event) => setTransactionDraft({ ...transactionDraft, accountId: event.target.value })}>
                  <option value="">Unassigned</option>
                  {data.accounts.map((account) => (
                    <option key={account.id} value={account.id}>{account.name}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="space-y-2 text-sm">
              <span className="font-medium">Notes</span>
              <Textarea value={transactionDraft.notes} onChange={(event) => setTransactionDraft({ ...transactionDraft, notes: event.target.value })} placeholder="Optional note for manual summaries or imported adjustments." />
            </label>

            <div className="flex flex-wrap gap-3">
              <Button onClick={() => void saveTransaction()} disabled={saving}>{saving ? "Saving..." : transactionDraft.id ? "Update transaction" : "Save transaction"}</Button>
              <Button variant="outline" onClick={() => setTransactionDraft(createTransactionDraft())} disabled={saving}>{transactionDraft.id ? "Cancel editing" : "Clear"}</Button>
            </div>

            {snapshot.transactionSummary.recentTransactions.length > 0 ? (
              <div className="rounded-2xl border border-border bg-background p-4">
                <h3 className="font-semibold text-foreground">Recent transactions</h3>
                <div className="mt-3 space-y-3">
                  {snapshot.transactionSummary.recentTransactions.map((transaction) => (
                    <div key={transaction.id} className="flex flex-col gap-2 border-t border-border pt-3 first:border-t-0 first:pt-0 md:flex-row md:items-start md:justify-between">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground">{transaction.description}</span>
                          <StatusBadge status={transaction.sourceType === "manual" ? "manual" : "synced"} />
                        </div>
                        <p className="text-sm text-muted-foreground">{transaction.category} • {formatCompactDate(transaction.date)}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{formatCurrency(transaction.amount)}</span>
                        <Button variant="outline" onClick={() => setTransactionDraft(createTransactionDraft(transaction))}>Edit</Button>
                        <Button variant="destructive" onClick={() => void deleteTransaction(transaction.id)} disabled={saving}>Delete</Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <EmptyState title="No transactions yet" detail="Add a few manual transactions or import summaries later to see category and account rollups here." />
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Allocations and contribution plans</CardTitle>
            <CardDescription>Understand asset mix, contribution intent, and whether the current plan lines up with your modeled assumptions.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <ProjectionSummary title="Largest asset bucket" value={snapshot.allocationSnapshot.byAssetGroup[0]?.label || "—"} detail={snapshot.allocationSnapshot.byAssetGroup[0] ? formatCurrency(snapshot.allocationSnapshot.byAssetGroup[0].value) : "No allocation data yet"} />
              <ProjectionSummary title="Debt share" value={formatPercent(snapshot.allocationSnapshot.liabilitiesShare)} detail="Share of included balances that are liabilities" />
              <ProjectionSummary title="Planned annual contributions" value={formatCurrency(snapshot.contributionPlanSummary.annualTotal)} detail="From contribution plan entries" />
              <ProjectionSummary title="Largest planned contribution" value={snapshot.contributionPlanSummary.byCategory[0]?.label || "—"} detail={snapshot.contributionPlanSummary.byCategory[0] ? formatCurrency(snapshot.contributionPlanSummary.byCategory[0].value) : "No plan entries yet"} />
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-border bg-background p-4">
                <h3 className="font-semibold text-foreground">Investable allocation</h3>
                <div className="mt-3 space-y-2">
                  {snapshot.allocationSnapshot.investableAllocation.map((item) => (
                    <div key={item.label} className="flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">{item.label}</span>
                      <span className="font-medium">{formatPercent(item.share)}</span>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4">
                <h3 className="font-semibold text-foreground">Planned vs modeled</h3>
                <div className="mt-3 space-y-2">
                  {snapshot.contributionPlanSummary.plannedVsAssumptions.map((item) => (
                    <div key={item.label} className="space-y-1 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">{item.label}</span>
                        <span className="font-medium">{formatDelta(item.delta)}</span>
                      </div>
                      <div className="text-xs text-muted-foreground">Planned {formatCurrency(item.planned)} vs modeled {formatCurrency(item.assumed)}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Plan name</span>
                <Input value={contributionPlanDraft.name} onChange={(event) => setContributionPlanDraft({ ...contributionPlanDraft, name: event.target.value })} placeholder="401(k) employee" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Amount</span>
                <Input type="number" value={contributionPlanDraft.amount} onChange={(event) => setContributionPlanDraft({ ...contributionPlanDraft, amount: event.target.value })} />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Frequency</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={contributionPlanDraft.frequency} onChange={(event) => setContributionPlanDraft({ ...contributionPlanDraft, frequency: event.target.value as ContributionPlanEntry["frequency"] })}>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Contribution type</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={contributionPlanDraft.contributionCategory} onChange={(event) => setContributionPlanDraft({ ...contributionPlanDraft, contributionCategory: event.target.value as ContributionPlanCategory })}>
                  {contributionCategoryOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Destination label</span>
                <Input value={contributionPlanDraft.destinationType} onChange={(event) => setContributionPlanDraft({ ...contributionPlanDraft, destinationType: event.target.value })} placeholder="Brokerage" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Destination account</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={contributionPlanDraft.destinationAccountId} onChange={(event) => setContributionPlanDraft({ ...contributionPlanDraft, destinationAccountId: event.target.value })}>
                  <option value="">Optional</option>
                  {data.accounts.map((account) => (
                    <option key={account.id} value={account.id}>{account.name}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="space-y-2 text-sm">
              <span className="font-medium">Notes</span>
              <Textarea value={contributionPlanDraft.notes} onChange={(event) => setContributionPlanDraft({ ...contributionPlanDraft, notes: event.target.value })} placeholder="Optional notes about employer matching, IRA timing, or cash reserve targets." />
            </label>

            <div className="flex flex-wrap gap-3">
              <Button onClick={() => void saveContributionPlan()} disabled={saving}>{saving ? "Saving..." : contributionPlanDraft.id ? "Update contribution plan" : "Save contribution plan"}</Button>
              <Button variant="outline" onClick={() => setContributionPlanDraft(createContributionPlanDraft())} disabled={saving}>{contributionPlanDraft.id ? "Cancel editing" : "Clear"}</Button>
            </div>

            {data.contributionPlans.length > 0 ? (
              <div className="space-y-3">
                {data.contributionPlans.map((plan) => (
                  <div key={plan.id} className="rounded-2xl border border-border bg-background p-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-foreground">{plan.name}</h3>
                          <StatusBadge status={plan.employerContribution ? "synced" : "manual"} />
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {formatCurrency(plan.amount)} {plan.frequency} to {plan.destinationType} • {plan.contributionCategory.replace("_", " ")}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="outline" onClick={() => setContributionPlanDraft(createContributionPlanDraft(plan))}>Edit</Button>
                        <Button variant="destructive" onClick={() => void deleteContributionPlan(plan.id)} disabled={saving}>Delete</Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.94fr_1.06fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Decision support</CardTitle>
            <CardDescription>Focused comparison views for the scenario tradeoffs that usually matter most in household planning.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {snapshot.decisionComparisons.length > 0 ? (
              snapshot.decisionComparisons.map((comparison) => (
                <div key={comparison.id} className="rounded-2xl border border-border bg-background p-4">
                  <h3 className="font-semibold text-foreground">{comparison.title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{comparison.description}</p>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    {snapshot.scenarioSummaries
                      .filter((summary) => comparison.scenarioIds.includes(summary.scenarioId))
                      .map((summary) => (
                        <div key={summary.scenarioId} className="rounded-2xl border border-border bg-card p-4">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="font-medium text-foreground">{summary.name}</h4>
                            {summary.scenarioId === data.activeScenarioId ? <StatusBadge status="active" /> : null}
                          </div>
                          <div className="mt-2 space-y-1 text-sm text-muted-foreground">
                            <div>Final net worth: {formatCurrency(summary.projectedNetWorth)}</div>
                            <div>FI year: {formatNullableYear(summary.fiYear)}</div>
                            <div>Debt-free year: {formatNullableYear(summary.debtFreeYear)}</div>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              ))
            ) : (
              <EmptyState title="No decision comparisons yet" detail="Add or keep a few contrasting scenarios and Jarbis will summarize the meaningful tradeoffs here." />
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Household timeline</CardTitle>
            <CardDescription>Track bigger household events separately from scenario-only planning events so you can see what life changes are coming up.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Title</span>
                <Input value={householdEventDraft.title} onChange={(event) => setHouseholdEventDraft({ ...householdEventDraft, title: event.target.value })} placeholder="Childcare starts" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Event type</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={householdEventDraft.eventType} onChange={(event) => setHouseholdEventDraft({ ...householdEventDraft, eventType: event.target.value as HouseholdFinanceEvent["eventType"] })}>
                  {householdEventTypeOptions.map((option) => (
                    <option key={option.value} value={option.value}>{option.label}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Year</span>
                <Input type="number" value={householdEventDraft.eventYear} onChange={(event) => setHouseholdEventDraft({ ...householdEventDraft, eventYear: event.target.value })} />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Amount</span>
                <Input type="number" value={householdEventDraft.amount} onChange={(event) => setHouseholdEventDraft({ ...householdEventDraft, amount: event.target.value })} placeholder="Optional" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Category</span>
                <Input value={householdEventDraft.category} onChange={(event) => setHouseholdEventDraft({ ...householdEventDraft, category: event.target.value })} placeholder="Family" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Projection impact</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={householdEventDraft.projectionImpactType} onChange={(event) => setHouseholdEventDraft({ ...householdEventDraft, projectionImpactType: event.target.value as HouseholdFinanceEvent["projectionImpactType"] })}>
                  <option value="cash">Cash</option>
                  <option value="invested">Invested</option>
                  <option value="retirement">Retirement</option>
                  <option value="crypto">Crypto</option>
                  <option value="debt">Debt</option>
                  <option value="home">Home</option>
                </select>
              </label>
              <label className="flex items-center justify-between rounded-2xl border border-border bg-background px-4 py-3 text-sm">
                <span className="font-medium">Enabled</span>
                <input type="checkbox" checked={householdEventDraft.enabled} onChange={(event) => setHouseholdEventDraft({ ...householdEventDraft, enabled: event.target.checked })} />
              </label>
            </div>

            <label className="space-y-2 text-sm">
              <span className="font-medium">Notes</span>
              <Textarea value={householdEventDraft.notes} onChange={(event) => setHouseholdEventDraft({ ...householdEventDraft, notes: event.target.value })} placeholder="Optional note about what this means for the household plan." />
            </label>

            <div className="flex flex-wrap gap-3">
              <Button onClick={() => void saveHouseholdEvent()} disabled={saving}>{saving ? "Saving..." : householdEventDraft.id ? "Update event" : "Save event"}</Button>
              <Button variant="outline" onClick={() => setHouseholdEventDraft(createHouseholdEventDraft())} disabled={saving}>{householdEventDraft.id ? "Cancel editing" : "Clear"}</Button>
            </div>

            {data.householdFinanceEvents.length > 0 ? (
              <div className="space-y-3">
                {data.householdFinanceEvents.map((event) => (
                  <div key={event.id} className="rounded-2xl border border-border bg-background p-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-foreground">{event.title}</h3>
                          <StatusBadge status={event.enabled ? "on_track" : "pending"} />
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {event.eventType.replace("_", " ")} • {event.eventYear} • {event.amount !== undefined ? formatCurrency(event.amount) : "No amount set"}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="outline" onClick={() => setHouseholdEventDraft(createHouseholdEventDraft(event))}>Edit</Button>
                        <Button variant="destructive" onClick={() => void deleteHouseholdEvent(event.id)} disabled={saving}>Delete</Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No household timeline events yet" detail="Add events like a house purchase, salary increase, childcare, or tuition phase to keep the long-term plan grounded in real life." />
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.94fr_1.06fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Scenario planning</CardTitle>
            <CardDescription>Keep a base case, branch into upside or caution, and compare the exact tradeoffs those changes create.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <label className="space-y-2 text-sm">
              <span className="font-medium">Active scenario</span>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={data.activeScenarioId}
                onChange={(event) => void persist({ ...data, activeScenarioId: event.target.value }, "Active scenario updated.")}
                disabled={saving}
              >
                {data.scenarios.map((scenario) => (
                  <option key={scenario.id} value={scenario.id}>
                    {scenario.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Scenario name</span>
                <Input value={scenarioDraft.name} onChange={(event) => setScenarioDraft({ ...scenarioDraft, name: event.target.value })} placeholder="House in 2030" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Description</span>
                <Input value={scenarioDraft.description} onChange={(event) => setScenarioDraft({ ...scenarioDraft, description: event.target.value })} placeholder="Buy a house and stop taxable contributions after the move" />
              </label>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button onClick={() => void saveScenario()} disabled={saving}>
                {saving ? "Saving..." : scenarioDraft.id ? "Update scenario" : "Create scenario"}
              </Button>
              <Button variant="outline" onClick={() => setScenarioDraft(createScenarioDraft())} disabled={saving}>
                {scenarioDraft.id ? "Cancel editing" : "Clear"}
              </Button>
            </div>

            <div className="space-y-3 rounded-2xl border border-border bg-card p-4">
              <div>
                <h3 className="font-semibold text-foreground">Start from a preset</h3>
                <p className="text-sm text-muted-foreground">
                  Add a ready-made scenario, then duplicate or edit it to fit your household plan.
                </p>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {scenarioPresets.map((preset) => (
                  <div key={preset.key} className="rounded-2xl border border-border bg-background p-4">
                    <div className="space-y-2">
                      <h4 className="font-medium text-foreground">{preset.name}</h4>
                      <p className="text-sm text-muted-foreground">{preset.description}</p>
                    </div>
                    <div className="mt-3">
                      <Button variant="outline" onClick={() => void addPresetScenario(preset.key)} disabled={saving}>
                        Add preset
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              {snapshot.scenarioSummaries.map((summary) => (
                <div key={summary.scenarioId} className="rounded-2xl border border-border bg-background p-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold">{summary.name}</h3>
                        {summary.scenarioId === data.activeScenarioId ? <StatusBadge status="active" /> : null}
                        <StatusBadge status={getComparisonTone(summary)} />
                      </div>
                      <div className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
                        <span>Ending net worth: {formatCurrency(summary.projectedNetWorth)}</span>
                        <span>Ending invested assets: {formatCurrency(summary.projectedInvestedAssets + summary.projectedRetirementAssets)}</span>
                        <span>FI year: {formatNullableYear(summary.fiYear)}</span>
                        <span>Debt-free year: {formatNullableYear(summary.debtFreeYear)}</span>
                        <span>Vs base: {formatDelta(summary.projectedNetWorth - (baseScenarioSummary?.projectedNetWorth || 0))}</span>
                      </div>
                      {summary.differingAssumptions.length > 0 ? (
                        <div className="flex flex-wrap gap-2">
                          {summary.differingAssumptions.map((item) => (
                            <Badge key={item} variant="outline" className="border-border bg-background text-muted-foreground">
                              {item}
                            </Badge>
                          ))}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">Matches the base assumptions.</p>
                      )}
                      <div className="rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
                        <span className="font-medium text-foreground">Scenario impact:</span>{" "}
                        {getScenarioImpactSummary(summary, baseScenarioSummary)}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button variant="outline" onClick={() => void persist({ ...data, activeScenarioId: summary.scenarioId }, "Active scenario updated.")} disabled={saving || summary.scenarioId === data.activeScenarioId}>
                        {summary.scenarioId === data.activeScenarioId ? "Active" : "Make active"}
                      </Button>
                      <Button variant="outline" onClick={() => setScenarioDraft(createScenarioDraft(data.scenarios.find((item) => item.id === summary.scenarioId)))} disabled={saving}>
                        Edit
                      </Button>
                      <Button variant="outline" onClick={() => void duplicateScenario(summary.scenarioId)} disabled={saving}>
                        Duplicate
                      </Button>
                      <Button variant="destructive" onClick={() => void deleteScenario(summary.scenarioId)} disabled={saving}>
                        Delete
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Scenario comparison</CardTitle>
            <CardDescription>Compare the active case against the rest of the lineup before you decide which path feels most realistic.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <ProjectionSummary title="Ending net worth" value={formatCurrency(endingRow?.netWorth || 0)} detail="End of the current projection horizon" />
              <ProjectionSummary title="Ending cash" value={formatCurrency(endingRow?.cashSafeAssets || 0)} detail="Checking, savings, and safe cash buckets" />
              <ProjectionSummary title="Ending crypto" value={formatCurrency(endingRow?.cryptoAssets || 0)} detail="Scenario-driven crypto bucket" />
              <ProjectionSummary title="Ending debt" value={formatCurrency(endingRow?.totalLiabilities || 0)} detail="Remaining debt including scenario mortgage" />
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <ProjectionSummary
                title="Net worth vs base"
                value={formatDelta((activeScenarioSummary?.projectedNetWorth || 0) - (baseScenarioSummary?.projectedNetWorth || 0))}
                detail="How far above or below the base path this scenario finishes"
              />
              <ProjectionSummary
                title="FI timing"
                value={getYearDeltaLabel(activeScenarioSummary?.fiYear || null, baseScenarioSummary?.fiYear || null, "FI")}
                detail="Earlier or later than the base path"
              />
              <ProjectionSummary
                title="Debt freedom"
                value={getYearDeltaLabel(activeScenarioSummary?.debtFreeYear || null, baseScenarioSummary?.debtFreeYear || null, "Debt freedom")}
                detail="Shows whether the scenario clears debt sooner"
              />
              <ProjectionSummary
                title="Coast FIRE"
                value={getYearDeltaLabel(activeScenarioSummary?.coastFiYear || null, baseScenarioSummary?.coastFiYear || null, "Coast FIRE")}
                detail="Useful for 'when could we ease off?' questions"
              />
            </div>

            <div className="rounded-2xl border border-border bg-background px-4 py-3 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Scenario impact:</span> {scenarioImpactSummary}
            </div>

            <div className="overflow-x-auto rounded-2xl border border-border">
              <table className="min-w-full text-left text-sm">
                <thead className="bg-muted/60 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Scenario</th>
                    <th className="px-4 py-3 font-medium">Final net worth</th>
                    <th className="px-4 py-3 font-medium">Vs base</th>
                    <th className="px-4 py-3 font-medium">FI year</th>
                    <th className="px-4 py-3 font-medium">Coast FIRE</th>
                    <th className="px-4 py-3 font-medium">Debt-free year</th>
                    <th className="px-4 py-3 font-medium">Impact summary</th>
                  </tr>
                </thead>
                <tbody>
                  {snapshot.scenarioSummaries.map((summary) => (
                    <tr key={summary.scenarioId} className="border-t border-border bg-background">
                      <td className="px-4 py-3 font-medium">{summary.name}</td>
                      <td className="px-4 py-3">{formatCurrency(summary.projectedNetWorth)}</td>
                      <td className="px-4 py-3">{formatDelta(summary.projectedNetWorth - (baseScenarioSummary?.projectedNetWorth || 0))}</td>
                      <td className="px-4 py-3">{formatNullableYear(summary.fiYear)}</td>
                      <td className="px-4 py-3">{formatNullableYear(summary.coastFiYear)}</td>
                      <td className="px-4 py-3">{formatNullableYear(summary.debtFreeYear)}</td>
                      <td className="px-4 py-3 text-muted-foreground">{getScenarioImpactSummary(summary, baseScenarioSummary)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.94fr_1.06fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Core assumptions for {activeScenario.name}</CardTitle>
            <CardDescription>These are the transparent inputs that drive the year-by-year engine. Rates use decimal form, so `0.07` means `7%`.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-foreground">Income, ages, and horizon</h3>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {[
                  ["Annual gross income", "annualGrossIncome"],
                  ["Annual spending", "annualSpending"],
                  ["Tax placeholder rate", "taxPlaceholderRate"],
                  ["Capital gains placeholder", "capitalGainsTaxRate"],
                  ["Retirement withdrawal placeholder", "retirementWithdrawalTaxRate"],
                  ["Current age", "currentAge"],
                  ["Partner age", "partnerAge"],
                  ["Projection start year", "projectionStartYear"],
                  ["Projection horizon", "projectionHorizonYears"],
                  ["Retirement age target", "targetRetirementAge"],
                  ["Household retirement year", "householdRetirementTargetYear"],
                  ["FI target number", "targetFINumber"],
                ].map(([label, key]) => (
                  <label key={key} className="space-y-2 text-sm">
                    <span className="font-medium">{label}</span>
                    <Input
                      type="number"
                      value={activeScenario.assumptions[key as keyof CFOAssumptions] as number}
                      onChange={(event) =>
                        updateActiveScenarioLocally((scenario) =>
                          updateScenarioAssumption(
                            scenario,
                            key as keyof CFOAssumptions,
                            Number(event.target.value || 0) as CFOAssumptions[keyof CFOAssumptions],
                          ),
                        )
                      }
                    />
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-foreground">Contributions and returns</h3>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {[
                  ["Net savings contribution", "annualNetSavingsContribution"],
                  ["Retirement contribution", "annualRetirementContribution"],
                  ["Employer retirement contribution", "employerRetirementContribution"],
                  ["Debt paydown", "annualDebtPaydown"],
                  ["Inflation rate", "inflationRate"],
                  ["Salary growth rate", "salaryGrowthRate"],
                  ["Savings growth rate", "savingsGrowthRate"],
                  ["Investment return", "investmentReturnRate"],
                  ["Retirement return", "retirementReturnRate"],
                  ["Cash return", "cashReturnRate"],
                  ["Crypto return", "cryptoReturnRate"],
                  ["Debt interest assumption", "debtInterestRateAssumption"],
                ].map(([label, key]) => (
                  <label key={key} className="space-y-2 text-sm">
                    <span className="font-medium">{label}</span>
                    <Input
                      type="number"
                      step={key.toLowerCase().includes("rate") || key.toLowerCase().includes("return") ? "0.001" : "1"}
                      value={activeScenario.assumptions[key as keyof CFOAssumptions] as number}
                      onChange={(event) =>
                        updateActiveScenarioLocally((scenario) =>
                          updateScenarioAssumption(
                            scenario,
                            key as keyof CFOAssumptions,
                            Number(event.target.value || 0) as CFOAssumptions[keyof CFOAssumptions],
                          ),
                        )
                      }
                    />
                  </label>
                ))}
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Debt payoff strategy</span>
                  <select
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={activeScenario.assumptions.debtPayoffStrategy}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(
                          scenario,
                          "debtPayoffStrategy",
                          event.target.value as CFOAssumptions["debtPayoffStrategy"],
                        ),
                      )
                    }
                  >
                    <option value="minimum">Minimum</option>
                    <option value="planned">Planned</option>
                    <option value="aggressive">Aggressive</option>
                  </select>
                </label>
              </div>
            </div>

            <Button onClick={() => void saveAssumptions()} disabled={saving}>
              {saving ? "Saving..." : "Save assumptions"}
            </Button>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Scenario tools</CardTitle>
          <CardDescription>These controls model the big what-ifs directly: dialing back savings, growing contributions over time, setting a crypto assumption, and planning a home purchase.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="rounded-2xl border border-border bg-background px-4 py-3 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">Scenario impact:</span> {toolImpactSummary}
            </div>

            <div className="space-y-3 rounded-2xl border border-border bg-background p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-foreground">Slow down contributions later</h3>
                  <p className="text-sm text-muted-foreground">Reduce or stop savings after a chosen year, then keep the portfolio compounding on its own.</p>
                </div>
                <input
                  type="checkbox"
                  checked={activeScenario.assumptions.contributionStopPlan.enabled}
                  onChange={(event) =>
                    updateActiveScenarioLocally((scenario) =>
                      updateScenarioAssumption(scenario, "contributionStopPlan", {
                        ...scenario.assumptions.contributionStopPlan,
                        enabled: event.target.checked,
                      }),
                    )
                  }
                />
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Change begins in</span>
                  <Input
                    type="number"
                    value={activeScenario.assumptions.contributionStopPlan.stopYear}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "contributionStopPlan", {
                          ...scenario.assumptions.contributionStopPlan,
                          stopYear: Number(event.target.value || new Date().getFullYear()),
                        }),
                      )
                    }
                  />
                </label>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Applies to</span>
                  <select
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={activeScenario.assumptions.contributionStopPlan.scope}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "contributionStopPlan", {
                          ...scenario.assumptions.contributionStopPlan,
                          scope: event.target.value as CFOAssumptions["contributionStopPlan"]["scope"],
                        }),
                      )
                    }
                  >
                    <option value="all">All contributions</option>
                    <option value="taxable">Taxable only</option>
                    <option value="retirement">Retirement only</option>
                  </select>
                </label>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Portion removed</span>
                  <Input
                    type="number"
                    step="0.05"
                    value={activeScenario.assumptions.contributionStopPlan.reductionPercent}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "contributionStopPlan", {
                          ...scenario.assumptions.contributionStopPlan,
                          reductionPercent: Number(event.target.value || 0),
                        }),
                      )
                    }
                  />
                </label>
              </div>
              <div className="rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
                By {contributionPreviewYear}, planned contributions would be {formatCurrency(contributionPreview.taxableContribution + contributionPreview.retirementContribution + contributionPreview.employerContribution)} per year.
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-border bg-background p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-foreground">Grow savings over time</h3>
                  <p className="text-sm text-muted-foreground">Raise taxable savings every year from a chosen starting point to see how much faster the plan compounds.</p>
                </div>
                <input
                  type="checkbox"
                  checked={activeScenario.assumptions.savingsIncreasePlan.enabled}
                  onChange={(event) =>
                    updateActiveScenarioLocally((scenario) =>
                      updateScenarioAssumption(scenario, "savingsIncreasePlan", {
                        ...scenario.assumptions.savingsIncreasePlan,
                        enabled: event.target.checked,
                      }),
                    )
                  }
                />
              </div>
              <div className="grid gap-4 md:grid-cols-3">
                <label className="space-y-2 text-sm">
                  <span className="font-medium">First higher-savings year</span>
                  <Input
                    type="number"
                    value={activeScenario.assumptions.savingsIncreasePlan.startYear}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "savingsIncreasePlan", {
                          ...scenario.assumptions.savingsIncreasePlan,
                          startYear: Number(event.target.value || new Date().getFullYear()),
                        }),
                      )
                    }
                  />
                </label>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Yearly increase</span>
                  <Input
                    type="number"
                    step="0.005"
                    value={activeScenario.assumptions.savingsIncreasePlan.annualIncreaseRate}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "savingsIncreasePlan", {
                          ...scenario.assumptions.savingsIncreasePlan,
                          annualIncreaseRate: Number(event.target.value || 0),
                        }),
                      )
                    }
                  />
                </label>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Optional max contribution</span>
                  <Input
                    type="number"
                    value={activeScenario.assumptions.savingsIncreasePlan.capAmount}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "savingsIncreasePlan", {
                          ...scenario.assumptions.savingsIncreasePlan,
                          capAmount: Number(event.target.value || 0),
                        }),
                      )
                    }
                  />
                </label>
              </div>
              <div className="rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
                This stacks on top of the base savings-growth assumption and affects taxable savings only.
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-border bg-background p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-foreground">Crypto value scenario</h3>
                  <p className="text-sm text-muted-foreground">Use this for a manual Bitcoin or crypto assumption. It does not pull live prices.</p>
                </div>
                <input
                  type="checkbox"
                  checked={activeScenario.assumptions.cryptoScenarioPlan.enabled}
                  onChange={(event) =>
                    updateActiveScenarioLocally((scenario) =>
                      updateScenarioAssumption(scenario, "cryptoScenarioPlan", {
                        ...scenario.assumptions.cryptoScenarioPlan,
                        enabled: event.target.checked,
                      }),
                    )
                  }
                />
              </div>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Target year</span>
                  <Input
                    type="number"
                    value={activeScenario.assumptions.cryptoScenarioPlan.targetYear}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "cryptoScenarioPlan", {
                          ...scenario.assumptions.cryptoScenarioPlan,
                          targetYear: Number(event.target.value || new Date().getFullYear()),
                        }),
                      )
                    }
                  />
                </label>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Mode</span>
                  <select
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={activeScenario.assumptions.cryptoScenarioPlan.mode}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "cryptoScenarioPlan", {
                          ...scenario.assumptions.cryptoScenarioPlan,
                          mode: event.target.value as CFOAssumptions["cryptoScenarioPlan"]["mode"],
                        }),
                      )
                    }
                  >
                    <option value="step_up">One-time step up</option>
                    <option value="higher_growth">Higher growth path</option>
                    <option value="account_override">Manual account override</option>
                  </select>
                </label>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Value in that year</span>
                  <Input
                    type="number"
                    value={activeScenario.assumptions.cryptoScenarioPlan.targetValue}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "cryptoScenarioPlan", {
                          ...scenario.assumptions.cryptoScenarioPlan,
                          targetValue: Number(event.target.value || 0),
                        }),
                      )
                    }
                  />
                </label>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Later growth rate</span>
                  <Input
                    type="number"
                    step="0.01"
                    value={activeScenario.assumptions.cryptoScenarioPlan.growthRateAfter}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "cryptoScenarioPlan", {
                          ...scenario.assumptions.cryptoScenarioPlan,
                          growthRateAfter: Number(event.target.value || 0),
                        }),
                      )
                    }
                  />
                </label>
              </div>
              <div className="rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
                One-time step up and manual override treat the chosen value as the year-end crypto balance. Higher growth path keeps growing from there.
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-border bg-background p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-foreground">Home purchase plan</h3>
                  <p className="text-sm text-muted-foreground">See how a future home purchase changes cash, debt, and ongoing yearly housing costs.</p>
                </div>
                <input
                  type="checkbox"
                  checked={activeScenario.assumptions.housePurchasePlan.enabled}
                  onChange={(event) =>
                    updateActiveScenarioLocally((scenario) =>
                      updateScenarioAssumption(scenario, "housePurchasePlan", {
                        ...scenario.assumptions.housePurchasePlan,
                        enabled: event.target.checked,
                      }),
                    )
                  }
                />
              </div>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {[
                  ["Purchase year", "purchaseYear"],
                  ["Home price", "homePrice"],
                  ["Down payment amount", "downPaymentAmount"],
                  ["Down payment percent", "downPaymentPercent"],
                  ["Closing costs", "closingCosts"],
                  ["Mortgage rate", "mortgageRate"],
                  ["Mortgage term years", "mortgageTermYears"],
                  ["Property tax", "annualPropertyTax"],
                  ["Insurance", "annualInsurance"],
                  ["Maintenance", "annualMaintenance"],
                  ["HOA", "annualHoa"],
                  ["Annual rent you would stop paying", "replaceAnnualRent"],
                  ["Home appreciation", "homeAppreciationRate"],
                ].map(([label, key]) => (
                  <label key={key} className="space-y-2 text-sm">
                    <span className="font-medium">{label}</span>
                    <Input
                      type="number"
                      step={key.toLowerCase().includes("rate") || key.toLowerCase().includes("percent") ? "0.001" : "1"}
                      value={activeScenario.assumptions.housePurchasePlan[key as keyof CFOAssumptions["housePurchasePlan"]] as number}
                      onChange={(event) =>
                        updateActiveScenarioLocally((scenario) =>
                          updateScenarioAssumption(scenario, "housePurchasePlan", {
                            ...scenario.assumptions.housePurchasePlan,
                            [key]: Number(event.target.value || 0),
                          }),
                        )
                      }
                    />
                  </label>
                ))}
                <label className="flex items-center justify-between rounded-2xl border border-border bg-card px-4 py-3 text-sm">
                  <span className="font-medium">Use down payment percent</span>
                  <input
                    type="checkbox"
                    checked={activeScenario.assumptions.housePurchasePlan.useDownPaymentPercent}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "housePurchasePlan", {
                          ...scenario.assumptions.housePurchasePlan,
                          useDownPaymentPercent: event.target.checked,
                        }),
                      )
                    }
                  />
                </label>
              </div>
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <ProjectionSummary title="Upfront cash" value={formatCurrency(housePreview.upfrontCashRequired)} detail="Down payment plus closing costs" />
                <ProjectionSummary title="Mortgage amount" value={formatCurrency(housePreview.mortgagePrincipal)} detail="Estimated loan at purchase" />
                <ProjectionSummary title="Monthly payment" value={formatCurrency(housePreview.monthlyPayment)} detail="Principal and interest only" />
                <ProjectionSummary title="Yearly housing change" value={formatCurrency(housePreview.netAnnualHousingChange)} detail="Mortgage plus carrying costs minus current rent" />
              </div>
            </div>

            <Button onClick={() => void saveAssumptions()} disabled={saving}>
              {saving ? "Saving..." : "Save scenario tools"}
            </Button>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.02fr_0.98fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Monthly plan</CardTitle>
            <CardDescription>
              Add recurring income and expense lines so the forecast reflects the monthly reality underneath the
              long-range scenario math.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <ProjectionSummary title="Planned income" value={formatCurrency(monthlyPlan.plannedMonthlyIncome)} detail="Monthly take-home plus after-tax recurring income" />
              <ProjectionSummary title="Planned expenses" value={formatCurrency(monthlyPlan.plannedMonthlyExpenses)} detail="Base spending plus recurring expense lines" />
              <ProjectionSummary title="Planned monthly net" value={formatCurrency(monthlyPlan.plannedMonthlyNet)} detail="After recurring items, savings, and debt paydown" />
              <ProjectionSummary title="Recurring lines" value={String(monthlyPlan.recurringIncomeCount + monthlyPlan.recurringExpenseCount)} detail={`${monthlyPlan.recurringIncomeCount} income and ${monthlyPlan.recurringExpenseCount} expense items`} />
            </div>

            <div className="flex flex-wrap gap-3">
              <Button
                variant="outline"
                onClick={() =>
                  updateActiveScenarioLocally((scenario) =>
                    updateScenarioAssumption(scenario, "recurringCashflows", [
                      ...scenario.assumptions.recurringCashflows,
                      createDefaultRecurringCashflowItem("income"),
                    ]),
                  )
                }
              >
                Add recurring income
              </Button>
              <Button
                variant="outline"
                onClick={() =>
                  updateActiveScenarioLocally((scenario) =>
                    updateScenarioAssumption(scenario, "recurringCashflows", [
                      ...scenario.assumptions.recurringCashflows,
                      createDefaultRecurringCashflowItem("expense"),
                    ]),
                  )
                }
              >
                Add recurring expense
              </Button>
            </div>

            {activeScenario.assumptions.recurringCashflows.length > 0 ? (
              <div className="space-y-3">
                {[...recurringIncomeItems, ...recurringExpenseItems].map((item) => (
                  <div key={item.id} className="space-y-3 rounded-2xl border border-border bg-background p-4">
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Title</span>
                        <Input
                          value={item.title}
                          onChange={(event) =>
                            updateRecurringCashflowItem(item.id, (current) => ({
                              ...current,
                              title: event.target.value,
                            }))
                          }
                          placeholder={item.type === "income" ? "Side income" : "Childcare"}
                        />
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Type</span>
                        <select
                          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                          value={item.type}
                          onChange={(event) =>
                            updateRecurringCashflowItem(item.id, (current) => ({
                              ...current,
                              type: event.target.value as CFORecurringCashflowItem["type"],
                            }))
                          }
                        >
                          {recurringCashflowTypeOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Amount</span>
                        <Input
                          type="number"
                          value={item.amount}
                          onChange={(event) =>
                            updateRecurringCashflowItem(item.id, (current) => ({
                              ...current,
                              amount: Number(event.target.value || 0),
                            }))
                          }
                        />
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Cadence</span>
                        <select
                          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                          value={item.cadence}
                          onChange={(event) =>
                            updateRecurringCashflowItem(item.id, (current) => ({
                              ...current,
                              cadence: event.target.value as CFORecurringCashflowItem["cadence"],
                            }))
                          }
                        >
                          {recurringCashflowCadenceOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Category</span>
                        <Input
                          value={item.category}
                          onChange={(event) =>
                            updateRecurringCashflowItem(item.id, (current) => ({
                              ...current,
                              category: event.target.value,
                            }))
                          }
                          placeholder="Housing"
                        />
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Start year</span>
                        <Input
                          type="number"
                          value={item.startYear}
                          onChange={(event) =>
                            updateRecurringCashflowItem(item.id, (current) => ({
                              ...current,
                              startYear: Number(event.target.value || new Date().getFullYear()),
                            }))
                          }
                        />
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">End year</span>
                        <Input
                          type="number"
                          value={item.endYear ?? ""}
                          onChange={(event) =>
                            updateRecurringCashflowItem(item.id, (current) => ({
                              ...current,
                              endYear: event.target.value ? Number(event.target.value) : null,
                            }))
                          }
                          placeholder="Optional"
                        />
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Yearly growth</span>
                        <Input
                          type="number"
                          step="0.001"
                          value={item.annualGrowthRate}
                          onChange={(event) =>
                            updateRecurringCashflowItem(item.id, (current) => ({
                              ...current,
                              annualGrowthRate: Number(event.target.value || 0),
                            }))
                          }
                        />
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Tax treatment</span>
                        <select
                          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                          value={item.taxTreatment}
                          onChange={(event) =>
                            updateRecurringCashflowItem(item.id, (current) => ({
                              ...current,
                              taxTreatment: event.target.value as CFORecurringCashflowItem["taxTreatment"],
                            }))
                          }
                        >
                          {recurringCashflowTaxOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Source</span>
                        <select
                          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                          value={item.source}
                          onChange={(event) =>
                            updateRecurringCashflowItem(item.id, (current) => ({
                              ...current,
                              source: event.target.value as CFORecurringCashflowItem["source"],
                            }))
                          }
                        >
                          <option value="manual">Manual</option>
                          <option value="ynab">YNAB</option>
                          <option value="plaid">Plaid</option>
                          <option value="csv">CSV</option>
                          <option value="ynab_rule">YNAB rule</option>
                          <option value="plaid_stream">Plaid stream</option>
                          <option value="csv_template">CSV template</option>
                        </select>
                      </label>
                      <label className="flex items-center justify-between rounded-2xl border border-border bg-card px-4 py-3 text-sm">
                        <span className="font-medium">Enabled</span>
                        <input
                          type="checkbox"
                          checked={item.enabled}
                          onChange={(event) =>
                            updateRecurringCashflowItem(item.id, (current) => ({
                              ...current,
                              enabled: event.target.checked,
                            }))
                          }
                        />
                      </label>
                    </div>

                    <div className="flex flex-col gap-3 md:flex-row">
                      <Textarea
                        value={item.notes}
                        onChange={(event) =>
                          updateRecurringCashflowItem(item.id, (current) => ({
                            ...current,
                            notes: event.target.value,
                          }))
                        }
                        placeholder="Optional context, like whether this comes from payroll, a side gig, tuition, or seasonal spending."
                      />
                      <Button
                        variant="destructive"
                        onClick={() =>
                          updateActiveScenarioLocally((scenario) =>
                            updateScenarioAssumption(
                              scenario,
                              "recurringCashflows",
                              scenario.assumptions.recurringCashflows.filter((current) => current.id !== item.id),
                            ),
                          )
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No recurring household lines yet"
                detail="Add recurring paychecks, childcare, tuition, subscriptions, or other repeating items when you want the monthly plan to reflect real household life."
              />
            )}

            <Button onClick={() => void saveAssumptions()} disabled={saving}>
              {saving ? "Saving..." : "Save monthly plan"}
            </Button>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Contribution routing and withdrawals</CardTitle>
            <CardDescription>
              Route savings and future withdrawals into the accounts that should receive them, while keeping the setup
              ready for future YNAB, Plaid, and CSV imports.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
              <ProjectionSummary title="Routing rules" value={String(snapshot.contributionMappingCount)} detail="Enabled destination rules across savings and withdrawals" />
              <ProjectionSummary title="Synced-ready providers" value={String(initialSyncFoundation.providers.length)} detail="Provider boundaries available for future imports" />
              <ProjectionSummary title="Projected yearly drawdown" value={formatCurrency(endingRow?.annualRetirementWithdrawalGross || 0)} detail="Gross withdrawal in the final projection year" />
              <ProjectionSummary title="Net drawdown to spend" value={formatCurrency(endingRow?.annualRetirementWithdrawalNet || 0)} detail="After the simple placeholder tax treatment" />
            </div>

            <div className="space-y-3 rounded-2xl border border-border bg-background p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-foreground">Retirement withdrawal plan</h3>
                  <p className="text-sm text-muted-foreground">
                    Turn this on when you want the forecast to model household drawdown after work income starts to
                    step back.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={activeScenario.assumptions.retirementWithdrawalPlan.enabled}
                  onChange={(event) =>
                    updateActiveScenarioLocally((scenario) =>
                      updateScenarioAssumption(scenario, "retirementWithdrawalPlan", {
                        ...scenario.assumptions.retirementWithdrawalPlan,
                        enabled: event.target.checked,
                      }),
                    )
                  }
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Start year</span>
                  <Input
                    type="number"
                    value={activeScenario.assumptions.retirementWithdrawalPlan.startYear}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "retirementWithdrawalPlan", {
                          ...scenario.assumptions.retirementWithdrawalPlan,
                          startYear: Number(event.target.value || new Date().getFullYear()),
                        }),
                      )
                    }
                  />
                </label>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Yearly withdrawal</span>
                  <Input
                    type="number"
                    value={activeScenario.assumptions.retirementWithdrawalPlan.annualWithdrawalAmount}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "retirementWithdrawalPlan", {
                          ...scenario.assumptions.retirementWithdrawalPlan,
                          annualWithdrawalAmount: Number(event.target.value || 0),
                        }),
                      )
                    }
                  />
                </label>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Yearly growth</span>
                  <Input
                    type="number"
                    step="0.001"
                    value={activeScenario.assumptions.retirementWithdrawalPlan.annualGrowthRate}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "retirementWithdrawalPlan", {
                          ...scenario.assumptions.retirementWithdrawalPlan,
                          annualGrowthRate: Number(event.target.value || 0),
                        }),
                      )
                    }
                  />
                </label>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Withdrawal tax placeholder</span>
                  <Input
                    type="number"
                    step="0.001"
                    value={activeScenario.assumptions.retirementWithdrawalPlan.taxRate}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "retirementWithdrawalPlan", {
                          ...scenario.assumptions.retirementWithdrawalPlan,
                          taxRate: Number(event.target.value || 0),
                        }),
                      )
                    }
                  />
                </label>
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Withdrawal style</span>
                  <select
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={activeScenario.assumptions.retirementWithdrawalPlan.strategy}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "retirementWithdrawalPlan", {
                          ...scenario.assumptions.retirementWithdrawalPlan,
                          strategy: event.target.value as CFOAssumptions["retirementWithdrawalPlan"]["strategy"],
                        }),
                      )
                    }
                  >
                    <option value="retirement_first">Retirement first</option>
                    <option value="pro_rata">Pro-rata with taxable</option>
                  </select>
                </label>
                <label className="flex items-center justify-between rounded-2xl border border-border bg-card px-4 py-3 text-sm">
                  <span className="font-medium">Adjust with inflation</span>
                  <input
                    type="checkbox"
                    checked={activeScenario.assumptions.retirementWithdrawalPlan.inflationAdjusted}
                    onChange={(event) =>
                      updateActiveScenarioLocally((scenario) =>
                        updateScenarioAssumption(scenario, "retirementWithdrawalPlan", {
                          ...scenario.assumptions.retirementWithdrawalPlan,
                          inflationAdjusted: event.target.checked,
                        }),
                      )
                    }
                  />
                </label>
              </div>

              <div className="flex flex-col gap-3 md:flex-row">
                <Textarea
                  value={activeScenario.assumptions.retirementWithdrawalPlan.notes}
                  onChange={(event) =>
                    updateActiveScenarioLocally((scenario) =>
                      updateScenarioAssumption(scenario, "retirementWithdrawalPlan", {
                        ...scenario.assumptions.retirementWithdrawalPlan,
                        notes: event.target.value,
                      }),
                    )
                  }
                  placeholder="Optional notes about when you expect earned income to taper off or how you want to think about retirement drawdown."
                />
                <Button
                  variant="outline"
                  onClick={() =>
                    updateActiveScenarioLocally((scenario) =>
                      updateScenarioAssumption(scenario, "retirementWithdrawalPlan", createDefaultRetirementWithdrawalPlan()),
                    )
                  }
                >
                  Reset plan
                </Button>
              </div>
            </div>

            <div className="space-y-3 rounded-2xl border border-border bg-background p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-semibold text-foreground">Contribution routing</h3>
                  <p className="text-sm text-muted-foreground">
                    These rules tell Jarbis where taxable savings, retirement contributions, employer money, and future
                    withdrawals should land.
                  </p>
                </div>
                <Button
                  variant="outline"
                  onClick={() =>
                    setData((current) => ({
                      ...current,
                      contributionSourceMappings: [
                        ...current.contributionSourceMappings,
                        createDefaultContributionSourceMapping(),
                      ],
                    }))
                  }
                  disabled={data.accounts.length === 0}
                >
                  Add routing rule
                </Button>
              </div>

              {data.contributionSourceMappings.length > 0 ? (
                <div className="space-y-3">
                  {data.contributionSourceMappings.map((mapping) => (
                    <div key={mapping.id} className="space-y-3 rounded-2xl border border-border bg-card p-4">
                      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                        <label className="space-y-2 text-sm">
                          <span className="font-medium">Money flow</span>
                          <select
                            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                            value={mapping.sourceType}
                            onChange={(event) =>
                              updateContributionMappingLocally(mapping.id, (current) => ({
                                ...current,
                                sourceType: event.target.value as CFOContributionSourceMapping["sourceType"],
                              }))
                            }
                          >
                            {contributionSourceOptions.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-2 text-sm">
                          <span className="font-medium">Target account</span>
                          <select
                            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                            value={mapping.accountId}
                            onChange={(event) =>
                              updateContributionMappingLocally(mapping.id, (current) => ({
                                ...current,
                                accountId: event.target.value,
                              }))
                            }
                          >
                            <option value="">Choose account</option>
                            {data.accounts.map((account) => (
                              <option key={account.id} value={account.id}>
                                {account.name}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="space-y-2 text-sm">
                          <span className="font-medium">Allocation share</span>
                          <Input
                            type="number"
                            step="0.05"
                            value={mapping.allocationPercent}
                            onChange={(event) =>
                              updateContributionMappingLocally(mapping.id, (current) => ({
                                ...current,
                                allocationPercent: Number(event.target.value || 0),
                              }))
                            }
                          />
                        </label>
                        <label className="flex items-center justify-between rounded-2xl border border-border bg-background px-4 py-3 text-sm">
                          <span className="font-medium">Enabled</span>
                          <input
                            type="checkbox"
                            checked={mapping.enabled}
                            onChange={(event) =>
                              updateContributionMappingLocally(mapping.id, (current) => ({
                                ...current,
                                enabled: event.target.checked,
                              }))
                            }
                          />
                        </label>
                      </div>

                      <div className="flex flex-col gap-3 md:flex-row">
                        <Textarea
                          value={mapping.notes}
                          onChange={(event) =>
                            updateContributionMappingLocally(mapping.id, (current) => ({
                              ...current,
                              notes: event.target.value,
                            }))
                          }
                          placeholder={`Optional note for ${formatSourceType(mapping.sourceType).toLowerCase()} routing.`}
                        />
                        <Button
                          variant="destructive"
                          onClick={() =>
                            setData((current) => ({
                              ...current,
                              contributionSourceMappings: current.contributionSourceMappings.filter(
                                (item) => item.id !== mapping.id,
                              ),
                            }))
                          }
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState
                  title="No routing rules yet"
                  detail={
                    data.accounts.length === 0
                      ? "Add a few accounts first, then you can tell Jarbis where taxable savings, retirement contributions, and future withdrawals should land."
                      : "Routing rules are optional, but they help the plan reflect where money actually ends up and make future imports easier to map."
                  }
                />
              )}
            </div>

            <div className="flex flex-wrap gap-3">
              <Button onClick={() => void saveAssumptions()} disabled={saving}>
                {saving ? "Saving..." : "Save withdrawal plan"}
              </Button>
              <Button variant="outline" onClick={() => void saveContributionMappings()} disabled={saving}>
                {saving ? "Saving..." : "Save routing rules"}
              </Button>
            </div>
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[1.02fr_0.98fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Planning events</CardTitle>
            <CardDescription>Add one-time or recurring events for bonuses, windfalls, large expenses, debt payoffs, or other future changes.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex justify-end">
              <Button
                variant="outline"
                onClick={() =>
                  updateActiveScenarioLocally((scenario) =>
                    updateScenarioAssumption(scenario, "planningEvents", [
                      ...scenario.assumptions.planningEvents,
                      createDefaultPlanningEvent(),
                    ]),
                  )
                }
              >
                Add planning event
              </Button>
            </div>

            {activeScenario.assumptions.planningEvents.length > 0 ? (
              <div className="space-y-3">
                {activeScenario.assumptions.planningEvents.map((event) => (
                  <div key={event.id} className="space-y-3 rounded-2xl border border-border bg-background p-4">
                    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Title</span>
                        <Input value={event.title} onChange={(inputEvent) => updateActiveScenarioLocally((scenario) => updatePlanningEvent(scenario, event.id, (item) => ({ ...item, title: inputEvent.target.value })))} />
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Type</span>
                        <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={event.type} onChange={(inputEvent) => updateActiveScenarioLocally((scenario) => updatePlanningEvent(scenario, event.id, (item) => ({ ...item, type: inputEvent.target.value as FinancialPlanningEvent["type"] })) )}>
                          <option value="custom">Custom</option>
                          <option value="windfall">Windfall</option>
                          <option value="bonus_income">Bonus income</option>
                          <option value="inheritance">Inheritance</option>
                          <option value="large_expense">Large expense</option>
                          <option value="planned_debt_payoff">Debt payoff</option>
                          <option value="contribution_stop">Contribution stop marker</option>
                          <option value="contribution_increase">Contribution increase marker</option>
                          <option value="crypto_override">Crypto override marker</option>
                        </select>
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Year</span>
                        <Input type="number" value={event.year} onChange={(inputEvent) => updateActiveScenarioLocally((scenario) => updatePlanningEvent(scenario, event.id, (item) => ({ ...item, year: Number(inputEvent.target.value || new Date().getFullYear()) })))} />
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Amount</span>
                        <Input type="number" value={event.amount} onChange={(inputEvent) => updateActiveScenarioLocally((scenario) => updatePlanningEvent(scenario, event.id, (item) => ({ ...item, amount: Number(inputEvent.target.value || 0) })))} />
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Recurrence</span>
                        <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={event.recurrenceType} onChange={(inputEvent) => updateActiveScenarioLocally((scenario) => updatePlanningEvent(scenario, event.id, (item) => ({ ...item, recurrenceType: inputEvent.target.value as FinancialPlanningEvent["recurrenceType"] })) )}>
                          <option value="once">Once</option>
                          <option value="yearly">Yearly</option>
                        </select>
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Category</span>
                        <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={event.category} onChange={(inputEvent) => updateActiveScenarioLocally((scenario) => updatePlanningEvent(scenario, event.id, (item) => ({ ...item, category: inputEvent.target.value as FinancialPlanningEvent["category"] })) )}>
                          <option value="income">Income</option>
                          <option value="expense">Expense</option>
                          <option value="housing">Housing</option>
                          <option value="debt">Debt</option>
                          <option value="investment">Investment</option>
                          <option value="crypto">Crypto</option>
                          <option value="custom">Custom</option>
                        </select>
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Impact target</span>
                        <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={event.impactTarget} onChange={(inputEvent) => updateActiveScenarioLocally((scenario) => updatePlanningEvent(scenario, event.id, (item) => ({ ...item, impactTarget: inputEvent.target.value as FinancialPlanningEvent["impactTarget"] })) )}>
                          <option value="cash">Cash</option>
                          <option value="invested">Invested</option>
                          <option value="retirement">Retirement</option>
                          <option value="crypto">Crypto</option>
                          <option value="debt">Debt</option>
                          <option value="home">Home</option>
                        </select>
                      </label>
                      <label className="flex items-center justify-between rounded-2xl border border-border bg-card px-4 py-3 text-sm">
                        <span className="font-medium">Enabled</span>
                        <input type="checkbox" checked={event.enabled} onChange={(inputEvent) => updateActiveScenarioLocally((scenario) => updatePlanningEvent(scenario, event.id, (item) => ({ ...item, enabled: inputEvent.target.checked })))} />
                      </label>
                    </div>

                    <div className="flex flex-col gap-3 md:flex-row">
                      <Textarea value={event.notes} onChange={(inputEvent) => updateActiveScenarioLocally((scenario) => updatePlanningEvent(scenario, event.id, (item) => ({ ...item, notes: inputEvent.target.value })))} placeholder="Explain what this event means or how the amount should be interpreted." />
                      <Button variant="destructive" onClick={() => updateActiveScenarioLocally((scenario) => updateScenarioAssumption(scenario, "planningEvents", scenario.assumptions.planningEvents.filter((item) => item.id !== event.id)))} disabled={saving}>
                        Remove
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No planning events yet" detail="Add bonuses, large expenses, debt payoffs, or custom future changes when you want a scenario to deviate from the baseline assumptions." />
            )}
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Forecast</CardTitle>
          <CardDescription>The forecast rolls one year at a time using separate return assumptions for cash, investments, retirement, crypto, debt, and housing.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {activeProjection.length > 0 ? (
              <>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  <ProjectionSummary title="FI year" value={String(formatNullableYear(activeScenarioSummary?.fiYear || null))} detail="First year net worth clears the FI target" />
                  <ProjectionSummary title="Debt-free year" value={String(formatNullableYear(activeScenarioSummary?.debtFreeYear || null))} detail="First year total liabilities hit zero" />
                  <ProjectionSummary title="Ending housing cost" value={formatCurrency(endingRow?.annualHousingCost || 0)} detail="Annual housing drag in the final projected year" />
                  <ProjectionSummary title="Ending contributions" value={formatCurrency(endingRow?.yearlyContributions || 0)} detail="Taxable, retirement, and employer contributions combined" />
                </div>

                <ProjectionChart rows={activeProjection} comparisonSeries={comparisonSeries} />

                <div className="overflow-x-auto rounded-2xl border border-border">
                  <table className="min-w-full text-left text-sm">
                    <thead className="bg-muted/60 text-muted-foreground">
                      <tr>
                        <th className="px-4 py-3 font-medium">Year</th>
                        <th className="px-4 py-3 font-medium">Age</th>
                        <th className="px-4 py-3 font-medium">Net worth</th>
                        <th className="px-4 py-3 font-medium">Assets</th>
                        <th className="px-4 py-3 font-medium">Liabilities</th>
                        <th className="px-4 py-3 font-medium">Cash</th>
                        <th className="px-4 py-3 font-medium">Invested</th>
                        <th className="px-4 py-3 font-medium">Retirement</th>
                        <th className="px-4 py-3 font-medium">Crypto</th>
                        <th className="px-4 py-3 font-medium">Debt</th>
                        <th className="px-4 py-3 font-medium">Savings</th>
                        <th className="px-4 py-3 font-medium">Recurring net</th>
                        <th className="px-4 py-3 font-medium">Taxes</th>
                        <th className="px-4 py-3 font-medium">Withdrawals</th>
                        <th className="px-4 py-3 font-medium">Spend target</th>
                        <th className="px-4 py-3 font-medium">Monthly net</th>
                        <th className="px-4 py-3 font-medium">Milestones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeProjection.map((row) => (
                        <tr key={row.year} className={`border-t border-border ${row.milestoneFlags.length > 0 ? "bg-primary/5" : "bg-background"}`}>
                          <td className="px-4 py-3 font-medium">{row.year}</td>
                          <td className="px-4 py-3">{row.age || "—"}</td>
                          <td className="px-4 py-3">{formatCurrency(row.netWorth)}</td>
                          <td className="px-4 py-3">{formatCurrency(row.totalAssets)}</td>
                          <td className="px-4 py-3">{formatCurrency(row.totalLiabilities)}</td>
                          <td className="px-4 py-3">{formatCurrency(row.cashSafeAssets)}</td>
                          <td className="px-4 py-3">{formatCurrency(row.investedAssets)}</td>
                          <td className="px-4 py-3">{formatCurrency(row.retirementAssets)}</td>
                          <td className="px-4 py-3">{formatCurrency(row.cryptoAssets)}</td>
                          <td className="px-4 py-3">{formatCurrency(row.debtBalance + row.mortgageBalance)}</td>
                          <td className="px-4 py-3">{formatCurrency(row.yearlyContributions)}</td>
                          <td className="px-4 py-3">{formatCurrency(row.annualRecurringIncome - row.annualRecurringExpenses)}</td>
                          <td className="px-4 py-3">{formatCurrency(row.annualTaxesEstimate)}</td>
                          <td className="px-4 py-3">{formatCurrency(row.annualRetirementWithdrawalNet)}</td>
                          <td className="px-4 py-3">{formatCurrency(row.annualSpendingTarget)}</td>
                          <td className="px-4 py-3">{formatCurrency(row.monthlyNetPlan)}</td>
                          <td className="px-4 py-3 text-muted-foreground">{row.milestoneFlags.slice(0, 2).join(", ") || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="rounded-2xl border border-border bg-background px-4 py-3 text-sm text-muted-foreground">
                  Savings combines taxable, retirement, and employer contributions. Recurring net combines recurring
                  income and recurring expenses. Withdrawals show the estimated spendable amount after the simple tax
                  placeholders.
                </div>
              </>
            ) : (
              <EmptyState title="Add at least one account" detail="The forecast becomes more useful once you have some real balances to project forward." />
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-6 xl:grid-cols-[0.94fr_1.06fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">{accountDraft.id ? "Edit account" : "Add account"}</CardTitle>
            <CardDescription>Balances are grouped into cash, invested, retirement, crypto, and debt buckets so each category can grow differently in the forecast.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Account name</span>
                <Input value={accountDraft.name} onChange={(event) => setAccountDraft({ ...accountDraft, name: event.target.value })} placeholder="Joint brokerage" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Institution</span>
                <Input value={accountDraft.institution} onChange={(event) => setAccountDraft({ ...accountDraft, institution: event.target.value })} placeholder="Vanguard" />
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Category</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={accountDraft.category} onChange={(event) => setAccountDraft({ ...accountDraft, category: event.target.value as FinancialAccountCategory, accountType: isLiabilityCategory(event.target.value as FinancialAccountCategory) ? "liability" : accountDraft.accountType })}>
                  {accountCategories.map((category) => (
                    <option key={category.value} value={category.value}>
                      {category.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Type</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={accountDraft.accountType} onChange={(event) => setAccountDraft({ ...accountDraft, accountType: event.target.value as FinancialAccount["accountType"] })}>
                  <option value="asset">Asset</option>
                  <option value="liability">Liability</option>
                </select>
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Owner</span>
                <Input value={accountDraft.owner} onChange={(event) => setAccountDraft({ ...accountDraft, owner: event.target.value })} placeholder="Household" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Balance</span>
                <Input type="number" value={accountDraft.balance} onChange={(event) => setAccountDraft({ ...accountDraft, balance: event.target.value })} />
              </label>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Interest rate</span>
                <Input type="number" step="0.001" value={accountDraft.interestRate} onChange={(event) => setAccountDraft({ ...accountDraft, interestRate: event.target.value })} />
              </label>
              <label className="flex items-center justify-between rounded-2xl border border-border bg-background px-4 py-3 text-sm">
                <span className="font-medium">Include in plan</span>
                <input type="checkbox" checked={accountDraft.includeInNetWorth} onChange={(event) => setAccountDraft({ ...accountDraft, includeInNetWorth: event.target.checked })} />
              </label>
            </div>

            <label className="space-y-2 text-sm">
              <span className="font-medium">Notes</span>
              <Textarea value={accountDraft.notes} onChange={(event) => setAccountDraft({ ...accountDraft, notes: event.target.value })} placeholder="Optional context about statement timing or how you want this balance interpreted." />
            </label>

            <div className="flex flex-wrap gap-3">
              <Button onClick={() => void saveAccount()} disabled={saving}>{saving ? "Saving..." : accountDraft.id ? "Update account" : "Save account"}</Button>
              <Button variant="outline" onClick={() => setAccountDraft(createAccountDraft())} disabled={saving}>{accountDraft.id ? "Cancel editing" : "Clear"}</Button>
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Accounts and goals</CardTitle>
            <CardDescription>The module stays local-first today, but the data model is ready for synced accounts, imported cashflow, and richer goal logic.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {data.accounts.length > 0 ? (
              <div className="space-y-3">
                {data.accounts.map((account) => (
                  <div key={account.id} className="rounded-2xl border border-border bg-background p-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-semibold">{account.name}</h3>
                          <StatusBadge status={account.includeInNetWorth ? "included" : "excluded"} />
                          <StatusBadge status={getDataSourceBadgeStatus(account.dataSource?.syncState || account.syncState, account.dataSource?.sourceType || account.source)} />
                          <StatusBadge status={account.dataSource?.reconciliationStatus === "matched" ? "on_track" : account.dataSource?.reconciliationStatus === "duplicate" || account.dataSource?.reconciliationStatus === "conflict" ? "watch" : "pending"} />
                        </div>
                        <div className="grid gap-2 text-sm text-muted-foreground md:grid-cols-2">
                          <span>{accountCategories.find((item) => item.value === account.category)?.label}</span>
                          <span>{account.accountType === "asset" ? "Asset" : "Liability"}</span>
                          <span>{account.owner || "Household"}</span>
                          <span>{formatCurrency(account.balance)}</span>
                          <span>Source of truth: {(account.dataSource?.sourceOfTruth || (account.source === "manual" ? "manual" : "imported_snapshot")).replace("_", " ")}</span>
                          <span>Last sync: {formatCompactDate(account.dataSource?.lastSyncedAt || account.lastBalanceSyncAt)}</span>
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="outline" onClick={() => setAccountDraft(createAccountDraft(account))}>Edit</Button>
                        <Button variant="destructive" onClick={() => void deleteAccount(account.id)} disabled={saving}>Delete</Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No accounts yet" detail="Add checking, brokerage, retirement, crypto, loan, or mortgage balances to make the forecast realistic." />
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <label className="space-y-2 text-sm">
                <span className="font-medium">Goal name</span>
                <Input value={goalDraft.name} onChange={(event) => setGoalDraft({ ...goalDraft, name: event.target.value })} placeholder="Emergency fund" />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Target amount</span>
                <Input type="number" value={goalDraft.targetAmount} onChange={(event) => setGoalDraft({ ...goalDraft, targetAmount: event.target.value })} />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Target year</span>
                <Input type="number" value={goalDraft.targetYear} onChange={(event) => setGoalDraft({ ...goalDraft, targetYear: event.target.value })} />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Funding source</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={goalDraft.fundingSource} onChange={(event) => setGoalDraft({ ...goalDraft, fundingSource: event.target.value as FinancialGoalFundingSource })}>
                  {fundingSources.map((source) => (
                    <option key={source.value} value={source.value}>
                      {source.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Goal type</span>
                <select className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm" value={goalDraft.goalType} onChange={(event) => setGoalDraft({ ...goalDraft, goalType: event.target.value as FinancialGoalType })}>
                  {goalTypes.map((goalType) => (
                    <option key={goalType.value} value={goalType.value}>
                      {goalType.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="space-y-2 text-sm">
              <span className="font-medium">Notes</span>
              <Textarea value={goalDraft.notes} onChange={(event) => setGoalDraft({ ...goalDraft, notes: event.target.value })} placeholder="Optional note about sequence, timing, or why this goal matters." />
            </label>

            <div className="flex flex-wrap gap-3">
              <Button onClick={() => void saveGoal()} disabled={saving}>{saving ? "Saving..." : goalDraft.id ? "Update goal" : "Save goal"}</Button>
              <Button variant="outline" onClick={() => setGoalDraft(createGoalDraft())} disabled={saving}>{goalDraft.id ? "Cancel editing" : "Clear"}</Button>
            </div>

            {snapshot.goals.length > 0 ? (
              <div className="space-y-3">
                {snapshot.goals.map((goalState) => (
                  <div key={goalState.goal.id} className="rounded-2xl border border-border bg-background p-4">
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg font-semibold">{goalState.goal.name}</h3>
                          <StatusBadge status={goalState.status === "reached" ? "done" : goalState.status === "on_track" ? "on_track" : "watch"} />
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {formatCurrency(goalState.currentValue)} of {formatCurrency(goalState.goal.targetAmount)} by {goalState.goal.targetYear}
                        </p>
                        <p className="text-xs text-muted-foreground">Reached year: {formatNullableYear(goalState.targetReachedYear)}</p>
                        <div className="h-2 overflow-hidden rounded-full bg-muted">
                          <div className="h-full bg-primary" style={{ width: `${Math.min(goalState.progress * 100, 100)}%` }} />
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="outline" onClick={() => setGoalDraft(createGoalDraft(goalState.goal))}>Edit</Button>
                        <Button variant="destructive" onClick={() => void deleteGoal(goalState.goal.id)} disabled={saving}>Delete</Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title="No goals yet" detail="Track an emergency fund, down payment, retirement, or debt-free target and the forecast will flag when it gets there." />
            )}

            <div className="rounded-2xl border border-border bg-background p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-semibold">Integration readiness</h3>
                <StatusBadge status="pending" />
              </div>
              <p className="mt-2 text-sm text-muted-foreground">
                {initialSyncFoundation.providers.length} provider foundations are in place for future YNAB, Plaid, and CSV work.
              </p>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
