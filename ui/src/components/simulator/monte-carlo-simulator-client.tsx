"use client";

import { useEffect, useMemo, useState } from "react";

import { AutoPlanPanel } from "@/components/simulator/auto-plan-panel";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { DecisionNextActions } from "@/components/simulator/decision-next-actions";
import { HomeAffordabilityPlanner } from "@/components/simulator/home-affordability-planner";
import { PageHeader } from "@/components/app/page-header";
import { RetirementGuidePlanner } from "@/components/simulator/retirement-guide-planner";
import { FormattedNumberInput } from "@/components/simulator/formatted-number-input";
import { SimulationFanChart } from "@/components/simulator/simulation-fan-chart";
import { SimulationOutcomeHistogram } from "@/components/simulator/simulation-outcome-histogram";
import { SimulationProbabilityGauge } from "@/components/simulator/simulation-probability-gauge";
import { SimulationScenarioComparisonChart } from "@/components/simulator/simulation-scenario-comparison-chart";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch, jsonRequest } from "@/lib/api";
import {
  cloneSimulationInputs,
  defaultSimulationForm,
  formatCompactCurrency,
  formatCurrency,
  formatPercent,
  formatSignedCurrency,
  formatYearsAsDate,
  simulationPresetDefaults,
  type SimulationInputs,
  type SimulationPreset,
  type SimulationResponse,
} from "@/lib/simulation";
import {
  buildAssumptionNotes,
  buildPlannerAnalysis,
  buildScenarioComparison,
  createSavedSimulationScenario,
  saveScenarioSnapshot,
  simulationScenarioStorageKey,
  type GoalProbabilityTarget,
  type OptimizeBy,
  type PlannerAnalysis,
  type SavedSimulationScenario,
  type ScenarioComparisonResult,
} from "@/lib/simulation-planner";

type GoalType = "retirement" | "home_purchase" | "emergency_fund" | "big_purchase" | "wealth_growth";
type ScenarioPresetChoice = SimulationPreset;
type StressTestMode = SimulationInputs["stress_test_mode"];

const goalTypeOptions: Array<{
  value: GoalType;
  label: string;
  description: string;
  defaults: Partial<SimulationInputs>;
  optimizeBy: OptimizeBy;
}> = [
  {
    value: "retirement",
    label: "Retirement",
    description: "Long-range savings goal with milestones along the way.",
    defaults: {
      target_amount: 1_500_000,
      years: 25,
      minimum_reserve_floor: 25_000,
      preset: "balanced",
      ...simulationPresetDefaults.balanced,
      milestones: [
        { name: "Emergency fund", target_amount: 30_000, target_year: 2 },
        { name: "Retirement halfway mark", target_amount: 600_000, target_year: 15 },
      ],
    },
    optimizeBy: "monthly_contribution",
  },
  {
    value: "home_purchase",
    label: "Home purchase",
    description: "Save toward a down payment while protecting reserve cash.",
    defaults: {
      target_amount: 120_000,
      years: 5,
      minimum_reserve_floor: 20_000,
      preset: "balanced",
      ...simulationPresetDefaults.balanced,
      milestones: [{ name: "Emergency fund", target_amount: 25_000, target_year: 2 }],
    },
    optimizeBy: "home_price",
  },
  {
    value: "emergency_fund",
    label: "Emergency fund",
    description: "Build a near-term reserve with a strong floor.",
    defaults: {
      target_amount: 30_000,
      years: 2,
      minimum_reserve_floor: 15_000,
      preset: "conservative",
      ...simulationPresetDefaults.conservative,
      milestones: [{ name: "Emergency fund", target_amount: 30_000, target_year: 2 }],
    },
    optimizeBy: "monthly_contribution",
  },
  {
    value: "big_purchase",
    label: "Big purchase",
    description: "Plan for a large expense without derailing the rest of the plan.",
    defaults: {
      target_amount: 40_000,
      years: 3,
      minimum_reserve_floor: 10_000,
      preset: "balanced",
      ...simulationPresetDefaults.balanced,
      milestones: [{ name: "Purchase fund", target_amount: 40_000, target_year: 3 }],
    },
    optimizeBy: "one_time_purchase",
  },
  {
    value: "wealth_growth",
    label: "Wealth growth",
    description: "General long-term growth with milestone checkpoints.",
    defaults: {
      target_amount: 500_000,
      years: 10,
      minimum_reserve_floor: 0,
      preset: "balanced",
      ...simulationPresetDefaults.balanced,
      milestones: [{ name: "First $250k", target_amount: 250_000, target_year: 6 }],
    },
    optimizeBy: "monthly_contribution",
  },
];

const scenarioPresetChoices: Array<{ value: ScenarioPresetChoice; label: string; description: string }> = [
  { value: "conservative", label: "Conservative", description: "Lower growth, lower risk." },
  { value: "balanced", label: "Balanced", description: "Moderate growth and risk." },
  { value: "aggressive", label: "Aggressive", description: "Higher growth, wider swings." },
];

const stressTestOptions: Array<{ value: StressTestMode; label: string; description: string }> = [
  { value: "none", label: "No extra stress", description: "Use the base assumptions only." },
  { value: "early_recession", label: "Early recession", description: "Bad sequence risk near the start of the plan." },
  { value: "clustered_downturn", label: "Clustered downturn", description: "Multiple weak years arrive together." },
  { value: "job_loss", label: "Job loss", description: "Income takes a temporary hit and savings pause." },
  { value: "market_and_expense_shock", label: "Market drop + expense spike", description: "A bad market coincides with extra costs." },
];

function toNumber(value: string, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function isoDateFromYears(years: number) {
  const next = new Date();
  next.setFullYear(next.getFullYear() + years);
  return next.toISOString().slice(0, 10);
}

function yearsFromTargetDate(value: string) {
  if (!value) {
    return 1;
  }
  const target = new Date(`${value}T12:00:00`);
  if (Number.isNaN(target.getTime())) {
    return 1;
  }
  const now = new Date();
  const diffYears = (target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24 * 365.25);
  return Math.max(1, Math.ceil(diffYears));
}

function optimizeLabel(optimizeBy: OptimizeBy) {
  switch (optimizeBy) {
    case "monthly_contribution":
      return "Required monthly contribution";
    case "target_date":
      return "Required timeline";
    case "goal_amount":
      return "Goal amount";
    case "home_price":
      return "Maximum safe home price";
    case "one_time_purchase":
      return "Maximum safe one-time purchase";
    case "monthly_spending":
      return "Maximum safe monthly spending";
    default:
      return "Decision variable";
  }
}

function renderSolverValue(result: PlannerAnalysis["primarySolver"]) {
  if (!result.feasible || result.solvedValue === null) {
    return "No clean answer yet";
  }
  if (result.optimizeBy === "target_date") {
    const years = Math.round(result.solvedValue);
    return `${years} years (${formatYearsAsDate(years)})`;
  }
  return formatCurrency(result.solvedValue);
}

function statusTone(probability: number) {
  if (probability >= 0.8) {
    return "border-emerald-200 bg-emerald-50";
  }
  if (probability >= 0.6) {
    return "border-amber-200 bg-amber-50";
  }
  return "border-rose-200 bg-rose-50";
}

function emptyShock() {
  return {
    year: 1,
    amount: -10_000,
    probability: 1,
    label: "One-time expense",
  };
}

function emptyBonus() {
  return {
    year: 1,
    amount: 10_000,
    probability: 1,
    label: "One-time bonus",
  };
}

function emptyPause() {
  return {
    start_year: 1,
    end_year: 1,
    contribution_multiplier: 0,
    label: "Contribution pause",
  };
}

function emptyExpensePhase() {
  return {
    start_year: 1,
    end_year: 2,
    annual_amount: 6_000,
    label: "Temporary expense phase",
  };
}

function emptyMilestone() {
  return {
    name: "New milestone",
    target_amount: 25_000,
    target_year: 2,
  };
}

function formatDeltaCurrency(delta: number | null | undefined) {
  if (typeof delta !== "number") {
    return "Run the analysis";
  }
  if (Math.abs(delta) < 1) {
    return "$0";
  }
  return formatSignedCurrency(delta);
}

function buildQuickSummary(
  result: SimulationResponse | null,
  analysis: PlannerAnalysis | null,
  targetProbability: number,
) {
  if (!result || !analysis) {
    return {
      headline: "Set a goal, then run the plan.",
      detail:
        "Jarbis will show whether you are on track, where the plan is most likely to fail first, what the biggest risk is, and which change helps the most.",
    };
  }

  const firstMilestoneRisk = result.summary.milestone_results.find((item) => item.probability_hit_target < targetProbability);
  const milestoneNote = firstMilestoneRisk
    ? ` The first likely miss is ${firstMilestoneRisk.name} at ${formatPercent(firstMilestoneRisk.probability_hit_target)} probability.`
    : "";

  return {
    headline: analysis.statusHeadline,
    detail: `${analysis.statusDetail} The median ending value is ${formatCompactCurrency(
      result.summary.final_p50,
    )}, while the downside case is ${formatCompactCurrency(
      result.summary.final_p10,
    )}. There is a ${formatPercent(result.summary.shortfall_probability)} chance of finishing short, and when the plan fails it misses by a median of ${formatCurrency(
      result.summary.median_shortfall_amount,
    )}.${milestoneNote} The strongest lever right now is ${analysis.bestLevers[0]?.label.toLowerCase() ?? "still being calculated"}.`,
  };
}

function PresetButtons<T extends string>({
  options,
  selected,
  onSelect,
}: {
  options: Array<{ value: T; label: string; description?: string }>;
  selected: T;
  onSelect: (value: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onSelect(option.value)}
          title={option.description}
          className={`rounded-full border px-3 py-2 text-sm transition-colors ${
            selected === option.value
              ? "border-primary/30 bg-primary/10 text-primary"
              : "border-border bg-card text-foreground hover:bg-accent"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function RangeField({
  label,
  value,
  min,
  max,
  step,
  valueLabel,
  help,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  valueLabel: string;
  help: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="space-y-2 text-sm">
      <div className="flex items-center justify-between gap-3">
        <span className="font-medium">{label}</span>
        <span className="text-xs text-muted-foreground">{valueLabel}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-2 w-full cursor-pointer appearance-none rounded-full bg-muted"
      />
      <p className="text-xs text-muted-foreground">{help}</p>
    </label>
  );
}

function MetricCard({
  label,
  value,
  explanation,
}: {
  label: string;
  value: string;
  explanation: string;
}) {
  return (
    <Card className="rounded-3xl border-border bg-card/90">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm">{label}</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="text-3xl font-semibold">{value}</div>
        <p className="mt-2 text-sm text-muted-foreground">{explanation}</p>
      </CardContent>
    </Card>
  );
}

export function MonteCarloSimulatorClient() {
  const [plannerView, setPlannerView] = useState<"monte_carlo" | "home_affordability" | "retirement_guide">("monte_carlo");
  const [activeMode, setActiveMode] = useState<"manual" | "auto">("manual");
  const [goalType, setGoalType] = useState<GoalType>("wealth_growth");
  const [form, setForm] = useState<SimulationInputs>(defaultSimulationForm);
  const [targetDateInput, setTargetDateInput] = useState(() => isoDateFromYears(defaultSimulationForm.years));
  const [goalProbability, setGoalProbability] = useState<GoalProbabilityTarget>(0.8);
  const [optimizeBy, setOptimizeBy] = useState<OptimizeBy>("monthly_contribution");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [result, setResult] = useState<SimulationResponse | null>(null);
  const [analysis, setAnalysis] = useState<PlannerAnalysis | null>(null);
  const [scenarioComparison, setScenarioComparison] = useState<ScenarioComparisonResult[]>([]);
  const [savedScenarios, setSavedScenarios] = useState<SavedSimulationScenario[]>([]);
  const [loading, setLoading] = useState(false);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [scenarioLoading, setScenarioLoading] = useState(false);
  const [error, setError] = useState("");
  const [analysisError, setAnalysisError] = useState("");
  const [scenarioError, setScenarioError] = useState("");
  const [scenarioNotice, setScenarioNotice] = useState("");

  const quickSummary = useMemo(() => buildQuickSummary(result, analysis, goalProbability), [analysis, goalProbability, result]);
  const recommendedContribution = analysis?.solverResults.find((item) => item.optimizeBy === "monthly_contribution");
  const stressHeadline = useMemo(() => {
    if (!scenarioComparison.length) {
      return "Run the stress tests to see how the plan behaves when things go wrong early.";
    }
    const weakest = [...scenarioComparison]
      .filter((item) => item.id !== "current")
      .sort((left, right) => left.summary.overall_probability_hit_target - right.summary.overall_probability_hit_target)[0];
    return weakest
      ? `${weakest.name} is the weakest stress case at ${formatPercent(weakest.summary.overall_probability_hit_target)} success.`
      : "Stress test comparison is ready.";
  }, [scenarioComparison]);
  const assumptionNotes = useMemo(() => buildAssumptionNotes(form), [form]);

  useEffect(() => {
    setTargetDateInput(isoDateFromYears(form.years));
  }, [form.years]);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    try {
      const stored = window.localStorage.getItem(simulationScenarioStorageKey);
      if (!stored) {
        return;
      }
      const parsed = JSON.parse(stored) as SavedSimulationScenario[];
      if (Array.isArray(parsed)) {
        setSavedScenarios(parsed.slice(0, 4));
      }
    } catch {
      // Ignore malformed local state and start fresh.
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }
    window.localStorage.setItem(simulationScenarioStorageKey, JSON.stringify(savedScenarios));
  }, [savedScenarios]);

  useEffect(() => {
    if (!result) {
      setAnalysis(null);
      setScenarioComparison([]);
      setAnalysisError("");
      setScenarioError("");
      return;
    }

    let cancelled = false;
    setAnalysisLoading(true);
    setScenarioLoading(true);
    setAnalysisError("");
    setScenarioError("");

    buildPlannerAnalysis(result.inputs, goalProbability, optimizeBy)
      .then((nextAnalysis) => {
        if (!cancelled) {
          setAnalysis(nextAnalysis);
        }
      })
      .catch((analysisFailure) => {
        if (!cancelled) {
          setAnalysis(null);
          setAnalysisError(analysisFailure instanceof Error ? analysisFailure.message : "Could not compute tradeoff recommendations.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setAnalysisLoading(false);
        }
      });

    buildScenarioComparison(result.inputs)
      .then((comparison) => {
        if (!cancelled) {
          setScenarioComparison(comparison);
        }
      })
      .catch((comparisonFailure) => {
        if (!cancelled) {
          setScenarioComparison([]);
          setScenarioError(comparisonFailure instanceof Error ? comparisonFailure.message : "Could not build stress comparisons.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setScenarioLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [goalProbability, optimizeBy, result]);

  function applyGoalPreset(nextGoalType: GoalType) {
    const preset = goalTypeOptions.find((option) => option.value === nextGoalType);
    if (!preset) {
      return;
    }
    setGoalType(nextGoalType);
    setOptimizeBy(preset.optimizeBy);
    setForm((current) => ({
      ...current,
      ...cloneSimulationInputs({
        ...current,
        ...preset.defaults,
      } as SimulationInputs),
    }));
  }

  function applyScenarioPreset(choice: ScenarioPresetChoice) {
    setForm((current) => ({
      ...current,
      preset: choice,
      ...simulationPresetDefaults[choice],
    }));
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setScenarioNotice("");

    try {
      const response = await apiFetch<SimulationResponse>("/api/simulate", jsonRequest(form, { method: "POST" }));
      setResult(response);
    } catch (submitError) {
      setResult(null);
      setError(submitError instanceof Error ? submitError.message : "Could not run the simulation.");
    } finally {
      setLoading(false);
    }
  }

  function saveCurrentScenario() {
    if (!result) {
      return;
    }
    setSavedScenarios((current) => {
      const next = saveScenarioSnapshot(current, createSavedSimulationScenario(result, current.length));
      setScenarioNotice(`Saved ${next[0]?.name || "scenario"} for quick comparison later.`);
      return next;
    });
  }

  function saveScenarioFromAutoPlan(scenario: SavedSimulationScenario) {
    setSavedScenarios((current) => {
      const next = saveScenarioSnapshot(current, {
        ...scenario,
        name: current.some((item) => item.name === scenario.name) ? `Auto plan ${current.length + 1}` : scenario.name,
      });
      setScenarioNotice(`Saved ${next[0]?.name || "scenario"} for quick comparison later.`);
      return next;
    });
  }

  function applyAutoPlanToManual(nextInputs: SimulationInputs) {
    setForm(nextInputs);
    setActiveMode("manual");
    setResult(null);
    setAnalysis(null);
    setScenarioComparison([]);
    setAnalysisError("");
    setScenarioError("");
    setScenarioNotice("Applied the Auto-Plan result to the planner. Run it to inspect milestones, risks, and tradeoffs.");
  }

  const probability = result?.summary.overall_probability_hit_target ?? 0;

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Planning"
        title={
          plannerView === "monte_carlo"
            ? "Monte Carlo Planner"
            : plannerView === "home_affordability"
              ? "Home Affordability Planner"
              : "Retirement Guide"
        }
        description={
          plannerView === "monte_carlo"
            ? "Use Jarbis to model real cash-flow changes, stress-test the plan, and see which tradeoff actually helps the most."
            : plannerView === "home_affordability"
              ? "Use Jarbis to evaluate a specific house purchase with cash-to-close math, reserve safety, and stress-tested downside risk."
              : "Use Jarbis to evaluate retirement readiness, realistic spending, safer retirement ages, and sequence-of-returns risk."
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant={plannerView === "monte_carlo" ? "default" : "outline"}
              onClick={() => setPlannerView("monte_carlo")}
            >
              Monte Carlo
            </Button>
            <Button
              type="button"
              variant={plannerView === "home_affordability" ? "default" : "outline"}
              onClick={() => setPlannerView("home_affordability")}
            >
              Home affordability
            </Button>
            <Button
              type="button"
              variant={plannerView === "retirement_guide" ? "default" : "outline"}
              onClick={() => setPlannerView("retirement_guide")}
            >
              Retirement guide
            </Button>
            {plannerView === "monte_carlo" ? (
              <>
                <Button type="button" variant={activeMode === "manual" ? "default" : "outline"} onClick={() => setActiveMode("manual")}>
                  Guided planner
                </Button>
                <Button type="button" variant={activeMode === "auto" ? "default" : "outline"} onClick={() => setActiveMode("auto")}>
                  Auto-Plan
                </Button>
              </>
            ) : null}
            {plannerView === "monte_carlo" && activeMode === "manual" && result ? (
              <Button type="button" variant="outline" onClick={saveCurrentScenario}>
                Save snapshot
              </Button>
            ) : null}
          </div>
        }
      />

      {plannerView === "home_affordability" ? <HomeAffordabilityPlanner /> : null}
      {plannerView === "retirement_guide" ? <RetirementGuidePlanner /> : null}

      {plannerView === "monte_carlo" && activeMode === "auto" ? (
        <AutoPlanPanel
          currentSimulationInputs={form}
          onApplyPlan={applyAutoPlanToManual}
          onSaveScenario={saveScenarioFromAutoPlan}
        />
      ) : null}

      {plannerView === "monte_carlo" && activeMode === "manual" ? (
        <>
          <section>
            <Card className="rounded-3xl border-border bg-card/90">
              <CardHeader>
                <CardTitle className="text-xl">1. Goal setup</CardTitle>
                <CardDescription>Set the goal, pick the base scenario, and optionally choose a built-in stress test. The rest stays tucked away.</CardDescription>
              </CardHeader>
              <CardContent>
                <form className="space-y-6" onSubmit={handleSubmit}>
                  <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
                    <div className="space-y-4">
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Goal type</span>
                        <select
                          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                          value={goalType}
                          onChange={(event) => applyGoalPreset(event.target.value as GoalType)}
                        >
                          {goalTypeOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <p className="text-xs text-muted-foreground">
                          {goalTypeOptions.find((option) => option.value === goalType)?.description}
                        </p>
                      </label>

                      <div className="space-y-2">
                        <div className="text-sm font-medium">Goal presets</div>
                        <PresetButtons options={goalTypeOptions} selected={goalType} onSelect={applyGoalPreset} />
                      </div>

                      <div className="space-y-2">
                        <div className="text-sm font-medium">Base market preset</div>
                        <PresetButtons options={scenarioPresetChoices} selected={form.preset} onSelect={applyScenarioPreset} />
                      </div>

                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Stress test preset</span>
                        <select
                          className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                          value={form.stress_test_mode}
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              stress_test_mode: event.target.value as StressTestMode,
                            }))
                          }
                        >
                          {stressTestOptions.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                        <p className="text-xs text-muted-foreground">
                          {stressTestOptions.find((option) => option.value === form.stress_test_mode)?.description}
                        </p>
                      </label>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Current balance</span>
                        <FormattedNumberInput
                          value={form.current_savings}
                          onValueChange={(value) => setForm((current) => ({ ...current, current_savings: value }))}
                        />
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Monthly contribution</span>
                        <FormattedNumberInput
                          value={form.monthly_contribution}
                          onValueChange={(value) => setForm((current) => ({ ...current, monthly_contribution: value }))}
                        />
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Goal amount</span>
                        <FormattedNumberInput
                          value={form.target_amount}
                          onValueChange={(value) => setForm((current) => ({ ...current, target_amount: value }))}
                        />
                      </label>
                      <label className="space-y-2 text-sm">
                        <span className="font-medium">Target date</span>
                        <Input
                          type="date"
                          value={targetDateInput}
                          onChange={(event) => {
                            setTargetDateInput(event.target.value);
                            setForm((current) => ({ ...current, years: yearsFromTargetDate(event.target.value) }));
                          }}
                        />
                        <p className="text-xs text-muted-foreground">About {form.years} year{form.years === 1 ? "" : "s"} away.</p>
                      </label>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <Button type="submit" disabled={loading}>
                      {loading ? "Running plan..." : "Run plan"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setGoalType("wealth_growth");
                        setGoalProbability(0.8);
                        setOptimizeBy("monthly_contribution");
                        setAdvancedOpen(false);
                        setForm(cloneSimulationInputs(defaultSimulationForm));
                        setTargetDateInput(isoDateFromYears(defaultSimulationForm.years));
                        setResult(null);
                        setAnalysis(null);
                        setScenarioComparison([]);
                        setError("");
                        setAnalysisError("");
                        setScenarioError("");
                        setScenarioNotice("");
                      }}
                    >
                      Reset
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </section>

          <section className="grid gap-6 xl:grid-cols-[1.08fr_0.92fr]">
            <Card className="rounded-3xl border-border bg-card/90">
              <CardHeader>
                <CardTitle className="text-xl">2. Quick summary</CardTitle>
                <CardDescription>Plain-English output that answers whether you are on track, where the plan fails first, and what change helps most.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {error ? <FeedbackMessage tone="error" message={error} /> : null}
                {analysisError ? <FeedbackMessage tone="error" message={analysisError} /> : null}
                {scenarioError ? <FeedbackMessage tone="error" message={scenarioError} /> : null}
                {scenarioNotice ? <FeedbackMessage tone="success" message={scenarioNotice} /> : null}

                <div className={`rounded-2xl border p-5 ${result ? statusTone(probability) : "border-border bg-background"}`}>
                  <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">{quickSummary.headline}</div>
                  <p className="mt-3 text-sm leading-6 text-foreground">{quickSummary.detail}</p>
                </div>

                {analysis?.biggestRisk ? (
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-2xl border border-border bg-background p-4">
                      <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Biggest risk</div>
                      <p className="mt-2 text-sm text-foreground">{analysis.biggestRisk}</p>
                    </div>
                    <div className="rounded-2xl border border-border bg-background p-4">
                      <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Where it fails first</div>
                      <p className="mt-2 text-sm text-foreground">{analysis.firstFailurePoint}</p>
                    </div>
                  </div>
                ) : null}

                {result?.summary.milestone_results.length ? (
                  <div className="rounded-2xl border border-border bg-background p-4">
                    <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Milestone outlook</div>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      {result.summary.milestone_results.map((milestone) => (
                        <div key={`${milestone.name}-${milestone.target_year}`} className="rounded-2xl border border-border/80 bg-card/70 p-3">
                          <div className="font-medium text-foreground">{milestone.name}</div>
                          <div className="mt-1 text-xs text-muted-foreground">
                            By year {milestone.target_year} • target {formatCompactCurrency(milestone.target_amount)}
                          </div>
                          <div className="mt-2 text-sm font-semibold text-foreground">
                            {formatPercent(milestone.probability_hit_target)} probability
                          </div>
                          <div className="mt-1 text-xs text-muted-foreground">
                            Median balance then: {formatCompactCurrency(milestone.median_balance_at_target)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}

                {analysisLoading || scenarioLoading ? (
                  <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                    Updating milestone, risk, and tradeoff analysis now.
                  </div>
                ) : null}
              </CardContent>
            </Card>

            {result ? (
              <SimulationProbabilityGauge probability={probability} threshold={goalProbability} />
            ) : (
              <Card className="rounded-3xl border-border bg-card/90">
                <CardHeader>
                  <CardTitle className="text-xl">Confidence indicator</CardTitle>
                  <CardDescription>This will show how close the current setup is to your chosen success threshold.</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                    Run the plan to see the current probability versus your target confidence level.
                  </div>
                </CardContent>
              </Card>
            )}
          </section>

          <section>
            <div className="mb-4">
              <h2 className="text-xl font-semibold text-foreground">3. Key numbers</h2>
              <p className="text-sm text-muted-foreground">The most important numbers, with plain-English meaning attached to each.</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                label="Probability of Success"
                value={result ? formatPercent(result.summary.overall_probability_hit_target) : "--"}
                explanation="The share of simulated paths that reach the goal while respecting the active safety rules."
              />
              <MetricCard
                label="Median Ending Value"
                value={result ? formatCompactCurrency(result.summary.final_p50) : "--"}
                explanation="The middle outcome: half of the simulated paths finish above this number and half below it."
              />
              <MetricCard
                label="Downside Case"
                value={result ? formatCompactCurrency(result.summary.final_p10) : "--"}
                explanation="A weaker-outcome case that shows how the plan behaves when markets or cash flow disappoint."
              />
              <MetricCard
                label="Recommended Monthly Change"
                value={formatDeltaCurrency(recommendedContribution?.delta)}
                explanation="The clearest monthly savings change if the goal is to improve the odds with the least ambiguity."
              />
            </div>
          </section>

          <section className="grid gap-6 xl:grid-cols-[1.02fr_0.98fr]">
            <Card className="rounded-3xl border-border bg-card/90">
              <CardHeader>
                <CardTitle className="text-xl">4. Best levers</CardTitle>
                <CardDescription>Ranked tradeoffs showing which changes improve the plan the most for the least disruption.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {analysis?.bestLevers.length ? (
                  analysis.bestLevers.slice(0, 3).map((lever) => (
                    <div key={lever.id} className="rounded-2xl border border-border bg-background p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="font-medium text-foreground">{lever.label}</div>
                        <div className="text-sm text-muted-foreground">
                          {lever.probabilityDelta >= 0 ? "+" : ""}
                          {formatPercent(lever.probabilityDelta)}
                        </div>
                      </div>
                      <p className="mt-2 text-sm text-muted-foreground">{lever.detail}</p>
                    </div>
                  ))
                ) : (
                  <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                    Run the plan to see which changes create the strongest improvement.
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="rounded-3xl border-border bg-card/90">
              <CardHeader>
                <CardTitle className="text-xl">Solve one tradeoff</CardTitle>
                <CardDescription>Use the solver when you already know which variable you want Jarbis to solve for.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <label className="space-y-2 text-sm">
                  <span className="font-medium">Solve for</span>
                  <select
                    className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                    value={optimizeBy}
                    onChange={(event) => setOptimizeBy(event.target.value as OptimizeBy)}
                  >
                    <option value="monthly_contribution">Required monthly contribution</option>
                    <option value="target_date">Required timeline</option>
                    <option value="goal_amount">Reachable goal amount</option>
                    <option value="home_price">Maximum safe home price</option>
                    <option value="one_time_purchase">Maximum safe one-time purchase</option>
                    <option value="monthly_spending">Maximum safe recurring monthly spending</option>
                  </select>
                </label>

                <RangeField
                  label="Success threshold"
                  value={goalProbability * 100}
                  min={50}
                  max={95}
                  step={1}
                  valueLabel={formatPercent(goalProbability)}
                  help="Raise this if you want the plan to feel safer before calling it good enough."
                  onChange={(value) => setGoalProbability(value / 100)}
                />

                <div className="rounded-2xl border border-border bg-background p-4">
                  <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">{optimizeLabel(optimizeBy)}</div>
                  <div className="mt-2 text-lg font-semibold text-foreground">
                    {analysis?.primarySolver ? renderSolverValue(analysis.primarySolver) : "Run the plan first"}
                  </div>
                  <p className="mt-2 text-sm text-muted-foreground">
                    {analysis?.primarySolver?.message ?? "Once the simulation runs, Jarbis will calculate the cleanest answer here."}
                  </p>
                </div>
              </CardContent>
            </Card>
          </section>

          <DecisionNextActions
            source="simulation_plan"
            summary={`${quickSummary.headline} ${quickSummary.detail}`}
            recommendations={analysis?.bestLevers.slice(0, 3).map((item) => ({
              id: item.id,
              label: item.label,
              detail: item.detail,
            })) || []}
          />

          <section>
            <Card className="rounded-3xl border-border bg-card/90">
              <CardHeader>
                <CardTitle className="text-xl">Current plan vs safer alternatives</CardTitle>
                <CardDescription>Compare the current plan with safer, more balanced, and more stretched versions side by side.</CardDescription>
              </CardHeader>
              <CardContent>
                {analysis?.planAlternatives.length ? (
                  <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                      <thead>
                        <tr className="border-b border-border text-left text-muted-foreground">
                          <th className="px-3 py-3 font-medium">Plan</th>
                          <th className="px-3 py-3 font-medium">Probability</th>
                          <th className="px-3 py-3 font-medium">Monthly savings</th>
                          <th className="px-3 py-3 font-medium">Years</th>
                          <th className="px-3 py-3 font-medium">Goal</th>
                          <th className="px-3 py-3 font-medium">Notes</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analysis.planAlternatives.map((plan) => (
                          <tr key={plan.id} className="border-b border-border/70">
                            <td className="px-3 py-3 font-medium">{plan.label}</td>
                            <td className="px-3 py-3">{formatPercent(plan.probability)}</td>
                            <td className="px-3 py-3">{formatCurrency(plan.monthlyContribution)}</td>
                            <td className="px-3 py-3">{plan.years}</td>
                            <td className="px-3 py-3">{formatCompactCurrency(plan.targetAmount)}</td>
                            <td className="px-3 py-3 text-muted-foreground">{plan.description}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                    Run the plan to compare the current setup with safer alternatives.
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          <section className="space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-foreground">5. Charts</h2>
              <p className="text-sm text-muted-foreground">The charts stay available, but the captions explain what they mean in plain language.</p>
            </div>

            <div className="grid gap-6 xl:grid-cols-2">
              <Card className="rounded-3xl border-border bg-card/90">
                <CardHeader>
                  <CardTitle className="text-xl">Projection fan chart</CardTitle>
                  <CardDescription>How the balance can spread from downside to upside over time.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {result ? (
                    <SimulationFanChart result={result} />
                  ) : (
                    <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                      Run the plan to show the projected range over time.
                    </div>
                  )}
                  <p className="text-sm text-muted-foreground">
                    The darker middle band is where many paths cluster. The wider band shows how much the final result can spread when returns and cash flow change over time.
                  </p>
                </CardContent>
              </Card>

              <Card className="rounded-3xl border-border bg-card/90">
                <CardHeader>
                  <CardTitle className="text-xl">Ending outcome histogram</CardTitle>
                  <CardDescription>Where the plan is most likely to land by the end date.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {result ? (
                    <SimulationOutcomeHistogram result={result} />
                  ) : (
                    <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                      Run the plan to show where ending values cluster.
                    </div>
                  )}
                  <p className="text-sm text-muted-foreground">
                    Taller bars mean more simulated paths ended in that value range. This is useful for seeing how much downside room the plan really has.
                  </p>
                </CardContent>
              </Card>
            </div>

            <Card className="rounded-3xl border-border bg-card/90">
              <CardHeader>
                <CardTitle className="text-xl">Stress comparison</CardTitle>
                <CardDescription>{stressHeadline}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {scenarioComparison.length ? (
                  <SimulationScenarioComparisonChart scenarios={scenarioComparison} />
                ) : (
                  <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                    Run the plan to compare early recession, clustered downturn, job loss, and combined-shock cases.
                  </div>
                )}
                <p className="text-sm text-muted-foreground">
                  Use this comparison to see whether the plan is only viable in normal conditions or still holds up when several bad things happen near the same time.
                </p>
              </CardContent>
            </Card>
          </section>

          <section>
            <Card className="rounded-3xl border-border bg-card/90">
              <CardHeader>
                <CardTitle className="text-xl">6. Advanced assumptions</CardTitle>
                <CardDescription>Open this only when you want to model changing cash flow, pauses, bonuses, expense phases, or custom milestones.</CardDescription>
              </CardHeader>
              <CardContent>
                <details open={advancedOpen} onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}>
                  <summary className="cursor-pointer list-none rounded-2xl border border-border bg-background px-4 py-3 text-sm font-medium text-foreground">
                    {advancedOpen ? "Hide advanced assumptions" : "Show advanced assumptions"}
                  </summary>

                  <div className="grid gap-6 pt-4 xl:grid-cols-2">
                    <RangeField
                      label="Expected return"
                      value={Math.round(form.annual_return_mean * 1000) / 10}
                      min={1}
                      max={12}
                      step={0.1}
                      valueLabel={`${(form.annual_return_mean * 100).toFixed(1)}%`}
                      help="Higher values assume stronger long-run growth."
                      onChange={(value) => setForm((current) => ({ ...current, annual_return_mean: value / 100 }))}
                    />
                    <RangeField
                      label="Volatility"
                      value={Math.round(form.annual_return_volatility * 1000) / 10}
                      min={1}
                      max={35}
                      step={0.1}
                      valueLabel={`${(form.annual_return_volatility * 100).toFixed(1)}%`}
                      help="Higher values widen the gap between downside and upside paths."
                      onChange={(value) => setForm((current) => ({ ...current, annual_return_volatility: value / 100 }))}
                    />
                    <RangeField
                      label="Inflation"
                      value={Math.round(form.annual_inflation_mean * 1000) / 10}
                      min={0}
                      max={8}
                      step={0.1}
                      valueLabel={`${(form.annual_inflation_mean * 100).toFixed(1)}%`}
                      help="Higher inflation makes future goals harder to reach."
                      onChange={(value) => setForm((current) => ({ ...current, annual_inflation_mean: value / 100 }))}
                    />
                    <RangeField
                      label="Salary growth"
                      value={Math.round(form.annual_salary_growth * 1000) / 10}
                      min={0}
                      max={8}
                      step={0.1}
                      valueLabel={`${(form.annual_salary_growth * 100).toFixed(1)}%`}
                      help="Use this when income should rise over time."
                      onChange={(value) => setForm((current) => ({ ...current, annual_salary_growth: value / 100 }))}
                    />
                    <RangeField
                      label="Contribution growth"
                      value={Math.round(form.annual_contribution_growth * 1000) / 10}
                      min={0}
                      max={8}
                      step={0.1}
                      valueLabel={`${(form.annual_contribution_growth * 100).toFixed(1)}%`}
                      help="Use this when the monthly savings amount should grow gradually over time."
                      onChange={(value) => setForm((current) => ({ ...current, annual_contribution_growth: value / 100 }))}
                    />
                    <RangeField
                      label="Success threshold"
                      value={goalProbability * 100}
                      min={50}
                      max={95}
                      step={1}
                      valueLabel={formatPercent(goalProbability)}
                      help="Raise this if you want the plan to feel safer before calling it successful."
                      onChange={(value) => setGoalProbability(value / 100)}
                    />

                    <label className="space-y-2 text-sm">
                      <span className="font-medium">Annual income</span>
                      <FormattedNumberInput
                        value={form.annual_income ?? 0}
                        onValueChange={(value) => setForm((current) => ({ ...current, annual_income: value }))}
                      />
                    </label>
                    <label className="space-y-2 text-sm">
                      <span className="font-medium">Annual core expenses</span>
                      <FormattedNumberInput
                        value={form.annual_expenses ?? 0}
                        onValueChange={(value) => setForm((current) => ({ ...current, annual_expenses: value }))}
                      />
                    </label>
                    <label className="space-y-2 text-sm">
                      <span className="font-medium">Recurring extra spending / month</span>
                      <FormattedNumberInput
                        value={form.recurring_extra_expenses}
                        onValueChange={(value) => setForm((current) => ({ ...current, recurring_extra_expenses: value }))}
                      />
                    </label>
                    <label className="space-y-2 text-sm">
                      <span className="font-medium">Emergency fund floor</span>
                      <FormattedNumberInput
                        value={form.minimum_reserve_floor}
                        onValueChange={(value) => setForm((current) => ({ ...current, minimum_reserve_floor: value }))}
                      />
                    </label>

                    <label className="xl:col-span-2 flex items-center gap-3 rounded-2xl border border-border bg-background px-4 py-3 text-sm">
                      <input
                        type="checkbox"
                        checked={form.reserve_floor_is_hard_constraint}
                        onChange={(event) =>
                          setForm((current) => ({ ...current, reserve_floor_is_hard_constraint: event.target.checked }))
                        }
                      />
                      <span>
                        Treat reserve floor as a hard failure rule
                        <span className="block text-xs text-muted-foreground">
                          When enabled, dipping below the reserve floor counts as a failed plan, not just a warning.
                        </span>
                      </span>
                    </label>

                    <div className="xl:col-span-2 space-y-3 rounded-2xl border border-border bg-background p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-medium">Contribution pause periods</div>
                          <div className="text-xs text-muted-foreground">
                            Add pauses for parental leave, a sabbatical, or any stretch when contributions drop temporarily.
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setForm((current) => ({
                              ...current,
                              contribution_pause_periods: [...current.contribution_pause_periods, emptyPause()],
                            }))
                          }
                        >
                          Add pause
                        </Button>
                      </div>
                      {form.contribution_pause_periods.length ? (
                        form.contribution_pause_periods.map((period, index) => (
                          <div key={`${period.label || "pause"}-${index}`} className="grid gap-3 rounded-2xl border border-border/80 bg-card/70 p-3 md:grid-cols-[1.1fr_0.7fr_0.7fr_0.8fr_auto]">
                            <Input
                              value={period.label ?? ""}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  contribution_pause_periods: current.contribution_pause_periods.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, label: event.target.value } : item,
                                  ),
                                }))
                              }
                            />
                            <FormattedNumberInput
                              value={period.start_year}
                              min={1}
                              onValueChange={(value) =>
                                setForm((current) => ({
                                  ...current,
                                  contribution_pause_periods: current.contribution_pause_periods.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, start_year: Math.max(1, value) } : item,
                                  ),
                                }))
                              }
                            />
                            <FormattedNumberInput
                              value={period.end_year}
                              min={1}
                              onValueChange={(value) =>
                                setForm((current) => ({
                                  ...current,
                                  contribution_pause_periods: current.contribution_pause_periods.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, end_year: Math.max(1, value) } : item,
                                  ),
                                }))
                              }
                            />
                            <Input
                              type="number"
                              step="0.1"
                              value={String(period.contribution_multiplier)}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  contribution_pause_periods: current.contribution_pause_periods.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, contribution_multiplier: Math.max(0, toNumber(event.target.value)) } : item,
                                  ),
                                }))
                              }
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={() =>
                                setForm((current) => ({
                                  ...current,
                                  contribution_pause_periods: current.contribution_pause_periods.filter((_, itemIndex) => itemIndex !== index),
                                }))
                              }
                            >
                              Remove
                            </Button>
                          </div>
                        ))
                      ) : (
                        <div className="rounded-2xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
                          No contribution pauses added yet.
                        </div>
                      )}
                    </div>

                    <div className="xl:col-span-2 space-y-3 rounded-2xl border border-border bg-background p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-medium">Bonuses and one-time expenses</div>
                          <div className="text-xs text-muted-foreground">
                            Use bonuses for upside cash flow and one-time expenses for known hits like repairs, tuition, or renovations.
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setForm((current) => ({
                                ...current,
                                one_time_bonuses: [...current.one_time_bonuses, emptyBonus()],
                              }))
                            }
                          >
                            Add bonus
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setForm((current) => ({
                                ...current,
                                one_time_shocks: [...current.one_time_shocks, emptyShock()],
                              }))
                            }
                          >
                            Add expense
                          </Button>
                        </div>
                      </div>
                      {[...form.one_time_bonuses.map((item) => ({ ...item, kind: "bonus" as const })), ...form.one_time_shocks.map((item) => ({ ...item, kind: "expense" as const }))].length ? (
                        <div className="space-y-3">
                          {form.one_time_bonuses.map((bonus, index) => (
                            <div key={`bonus-${index}`} className="grid gap-3 rounded-2xl border border-border/80 bg-card/70 p-3 md:grid-cols-[1.2fr_0.7fr_0.8fr_auto]">
                              <Input
                                value={bonus.label ?? ""}
                                onChange={(event) =>
                                  setForm((current) => ({
                                    ...current,
                                    one_time_bonuses: current.one_time_bonuses.map((item, itemIndex) =>
                                      itemIndex === index ? { ...item, label: event.target.value } : item,
                                    ),
                                  }))
                                }
                              />
                              <FormattedNumberInput
                                value={bonus.year}
                                min={1}
                                onValueChange={(value) =>
                                  setForm((current) => ({
                                    ...current,
                                    one_time_bonuses: current.one_time_bonuses.map((item, itemIndex) =>
                                      itemIndex === index ? { ...item, year: Math.max(1, value) } : item,
                                    ),
                                  }))
                                }
                              />
                              <FormattedNumberInput
                                value={bonus.amount}
                                onValueChange={(value) =>
                                  setForm((current) => ({
                                    ...current,
                                    one_time_bonuses: current.one_time_bonuses.map((item, itemIndex) =>
                                      itemIndex === index ? { ...item, amount: Math.abs(value) } : item,
                                    ),
                                  }))
                                }
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                onClick={() =>
                                  setForm((current) => ({
                                    ...current,
                                    one_time_bonuses: current.one_time_bonuses.filter((_, itemIndex) => itemIndex !== index),
                                  }))
                                }
                              >
                                Remove
                              </Button>
                            </div>
                          ))}
                          {form.one_time_shocks.map((shock, index) => (
                            <div key={`shock-${index}`} className="grid gap-3 rounded-2xl border border-border/80 bg-card/70 p-3 md:grid-cols-[1.2fr_0.7fr_0.8fr_auto]">
                              <Input
                                value={shock.label ?? ""}
                                onChange={(event) =>
                                  setForm((current) => ({
                                    ...current,
                                    one_time_shocks: current.one_time_shocks.map((item, itemIndex) =>
                                      itemIndex === index ? { ...item, label: event.target.value } : item,
                                    ),
                                  }))
                                }
                              />
                              <FormattedNumberInput
                                value={shock.year}
                                min={1}
                                onValueChange={(value) =>
                                  setForm((current) => ({
                                    ...current,
                                    one_time_shocks: current.one_time_shocks.map((item, itemIndex) =>
                                      itemIndex === index ? { ...item, year: Math.max(1, value) } : item,
                                    ),
                                  }))
                                }
                              />
                              <FormattedNumberInput
                                value={shock.amount}
                                allowNegative
                                onValueChange={(value) =>
                                  setForm((current) => ({
                                    ...current,
                                    one_time_shocks: current.one_time_shocks.map((item, itemIndex) =>
                                      itemIndex === index ? { ...item, amount: value } : item,
                                    ),
                                  }))
                                }
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                onClick={() =>
                                  setForm((current) => ({
                                    ...current,
                                    one_time_shocks: current.one_time_shocks.filter((_, itemIndex) => itemIndex !== index),
                                  }))
                                }
                              >
                                Remove
                              </Button>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="rounded-2xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
                          No one-time bonuses or expenses added yet.
                        </div>
                      )}
                    </div>

                    <div className="xl:col-span-2 space-y-3 rounded-2xl border border-border bg-background p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-medium">Temporary expense phases</div>
                          <div className="text-xs text-muted-foreground">
                            Model childcare, renovation carrying costs, temporary rent overlap, or any finite expense phase.
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setForm((current) => ({
                              ...current,
                              temporary_expense_phases: [...current.temporary_expense_phases, emptyExpensePhase()],
                            }))
                          }
                        >
                          Add phase
                        </Button>
                      </div>
                      {form.temporary_expense_phases.length ? (
                        form.temporary_expense_phases.map((phase, index) => (
                          <div key={`${phase.label || "phase"}-${index}`} className="grid gap-3 rounded-2xl border border-border/80 bg-card/70 p-3 md:grid-cols-[1.1fr_0.7fr_0.7fr_0.8fr_auto]">
                            <Input
                              value={phase.label ?? ""}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  temporary_expense_phases: current.temporary_expense_phases.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, label: event.target.value } : item,
                                  ),
                                }))
                              }
                            />
                            <FormattedNumberInput
                              value={phase.start_year}
                              min={1}
                              onValueChange={(value) =>
                                setForm((current) => ({
                                  ...current,
                                  temporary_expense_phases: current.temporary_expense_phases.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, start_year: Math.max(1, value) } : item,
                                  ),
                                }))
                              }
                            />
                            <FormattedNumberInput
                              value={phase.end_year}
                              min={1}
                              onValueChange={(value) =>
                                setForm((current) => ({
                                  ...current,
                                  temporary_expense_phases: current.temporary_expense_phases.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, end_year: Math.max(1, value) } : item,
                                  ),
                                }))
                              }
                            />
                            <FormattedNumberInput
                              value={phase.annual_amount}
                              onValueChange={(value) =>
                                setForm((current) => ({
                                  ...current,
                                  temporary_expense_phases: current.temporary_expense_phases.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, annual_amount: Math.abs(value) } : item,
                                  ),
                                }))
                              }
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={() =>
                                setForm((current) => ({
                                  ...current,
                                  temporary_expense_phases: current.temporary_expense_phases.filter((_, itemIndex) => itemIndex !== index),
                                }))
                              }
                            >
                              Remove
                            </Button>
                          </div>
                        ))
                      ) : (
                        <div className="rounded-2xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
                          No temporary expense phases added yet.
                        </div>
                      )}
                    </div>

                    <div className="xl:col-span-2 space-y-3 rounded-2xl border border-border bg-background p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-medium">Milestones</div>
                          <div className="text-xs text-muted-foreground">
                            Track checkpoints like an emergency fund, a down payment, renovation fund, or retirement marker.
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            setForm((current) => ({
                              ...current,
                              milestones: [...current.milestones, emptyMilestone()],
                            }))
                          }
                        >
                          Add milestone
                        </Button>
                      </div>
                      {form.milestones.length ? (
                        form.milestones.map((milestone, index) => (
                          <div key={`${milestone.name}-${index}`} className="grid gap-3 rounded-2xl border border-border/80 bg-card/70 p-3 md:grid-cols-[1.2fr_0.8fr_0.8fr_auto]">
                            <Input
                              value={milestone.name}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  milestones: current.milestones.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, name: event.target.value } : item,
                                  ),
                                }))
                              }
                            />
                            <FormattedNumberInput
                              value={milestone.target_year}
                              min={1}
                              onValueChange={(value) =>
                                setForm((current) => ({
                                  ...current,
                                  milestones: current.milestones.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, target_year: Math.max(1, value) } : item,
                                  ),
                                }))
                              }
                            />
                            <FormattedNumberInput
                              value={milestone.target_amount}
                              onValueChange={(value) =>
                                setForm((current) => ({
                                  ...current,
                                  milestones: current.milestones.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, target_amount: Math.abs(value) } : item,
                                  ),
                                }))
                              }
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={() =>
                                setForm((current) => ({
                                  ...current,
                                  milestones: current.milestones.filter((_, itemIndex) => itemIndex !== index),
                                }))
                              }
                            >
                              Remove
                            </Button>
                          </div>
                        ))
                      ) : (
                        <div className="rounded-2xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
                          No milestones added yet. Add one if you want Jarbis to show where the plan is most likely to fail first.
                        </div>
                      )}
                    </div>

                    {assumptionNotes.length ? (
                      <div className="xl:col-span-2 flex flex-wrap gap-2">
                        {assumptionNotes.map((note) => (
                          <span
                            key={note}
                            className="rounded-full border border-border bg-background px-3 py-1 text-xs text-muted-foreground"
                          >
                            {note}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </details>
              </CardContent>
            </Card>
          </section>
        </>
      ) : null}
    </div>
  );
}
