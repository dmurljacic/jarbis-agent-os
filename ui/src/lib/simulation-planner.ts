import { apiFetch, jsonRequest } from "@/lib/api";
import {
  cloneSimulationInputs,
  formatCompactCurrency,
  formatContributionGrowth,
  formatCurrency,
  formatPercent,
  formatYearsAsDate,
  simulationPresetDefaults,
  type SimulationInputs,
  type SimulationPreset,
  type SimulationResponse,
} from "@/lib/simulation";

export type GoalProbabilityTarget = number;
export type OptimizeBy =
  | "monthly_contribution"
  | "target_date"
  | "goal_amount"
  | "home_price"
  | "one_time_purchase"
  | "monthly_spending";

export type GoalSolverResult = {
  optimizeBy: OptimizeBy;
  targetProbability: number;
  solvedValue: number | null;
  delta: number | null;
  feasible: boolean;
  achievedProbability: number | null;
  message: string;
};

export type PlannerRecommendation = {
  id: string;
  optimizeBy: OptimizeBy | "status" | "safest";
  title: string;
  detail: string;
};

export type SensitivityInsight = {
  id: string;
  label: string;
  probabilityDelta: number;
  detail: string;
};

export type LeverRecommendation = {
  id: string;
  label: string;
  optimizeBy: OptimizeBy | "preset";
  burdenScore: number;
  probabilityDelta: number;
  resultingProbability: number;
  detail: string;
  inputs: SimulationInputs;
};

export type PlanAlternative = {
  id: "current" | "safest" | "balanced" | "stretch";
  label: string;
  description: string;
  probability: number;
  monthlyContribution: number;
  years: number;
  targetAmount: number;
  recurringExtraSpending: number;
  preset: SimulationPreset;
};

export type PlannerAnalysis = {
  primarySolver: GoalSolverResult;
  solverResults: GoalSolverResult[];
  recommendations: PlannerRecommendation[];
  sensitivityInsights: SensitivityInsight[];
  biggestImpact: SensitivityInsight | null;
  bestLevers: LeverRecommendation[];
  planAlternatives: PlanAlternative[];
  biggestRisk: string;
  firstFailurePoint: string;
  statusHeadline: string;
  statusDetail: string;
};

export type SavedSimulationScenario = {
  id: string;
  name: string;
  createdAt: string;
  inputs: Pick<SimulationInputs, "preset" | "years" | "monthly_contribution" | "target_amount">;
  summary: {
    final_p10?: number;
    final_p50: number;
    final_p90: number;
    overall_probability_hit_target: number;
  };
};

export type ScenarioComparisonScenarioId =
  | "current"
  | "early_recession"
  | "clustered_downturn"
  | "job_loss"
  | "market_and_expense_shock";

export type ScenarioComparisonResult = {
  id: ScenarioComparisonScenarioId;
  name: string;
  description: string;
  inputs: SimulationInputs;
  summary: Pick<
    SimulationResponse["summary"],
    | "final_p10"
    | "final_p50"
    | "final_p90"
    | "overall_probability_hit_target"
    | "shortfall_probability"
    | "probability_breaching_reserve_floor"
  >;
};

export const simulationScenarioStorageKey = "jarbis-monte-carlo-scenarios";

function createAnalysisInputs(inputs: SimulationInputs): SimulationInputs {
  const base = cloneSimulationInputs(inputs);
  return {
    ...base,
    simulations: Math.min(Math.max(base.simulations, 1400), 3200),
    seed: base.seed ?? 42,
  };
}

async function requestSimulation(inputs: SimulationInputs): Promise<SimulationResponse> {
  return apiFetch<SimulationResponse>("/api/simulate", jsonRequest(inputs, { method: "POST" }));
}

function cacheKey(inputs: SimulationInputs) {
  return JSON.stringify(inputs);
}

function withRoundedValue(value: number, step: number, direction: "up" | "down" = "up") {
  if (direction === "down") {
    return Math.floor(value / step) * step;
  }
  return Math.ceil(value / step) * step;
}

async function createSimulationRunner() {
  const cache = new Map<string, Promise<SimulationResponse>>();

  return async (inputs: SimulationInputs) => {
    const key = cacheKey(inputs);
    const existing = cache.get(key);
    if (existing) {
      return existing;
    }
    const pending = requestSimulation(inputs);
    cache.set(key, pending);
    return pending;
  };
}

function addOneTimeExpense(inputs: SimulationInputs, amount: number, label: string): SimulationInputs {
  return {
    ...inputs,
    one_time_shocks: [
      ...inputs.one_time_shocks.map((shock) => ({ ...shock })),
      {
        year: 1,
        amount: -Math.abs(amount),
        probability: 1,
        label,
      },
    ],
  };
}

function stressScenarioInput(inputs: SimulationInputs, mode: ScenarioComparisonScenarioId): SimulationInputs {
  if (mode === "current") {
    return cloneSimulationInputs(inputs);
  }

  return {
    ...cloneSimulationInputs(inputs),
    stress_test_mode: mode,
  };
}

async function solveMinimumValue(
  inputs: SimulationInputs,
  targetProbability: number,
  optimizeBy: OptimizeBy,
  initialLow: number,
  initialHigh: number,
  maximumHigh: number,
  step: number,
  applyValue: (inputs: SimulationInputs, value: number) => SimulationInputs,
  buildMessage: (value: number, delta: number) => string,
  infeasibleMessage: (probability: number) => string,
  run: (inputs: SimulationInputs) => Promise<SimulationResponse>,
) {
  let low = initialLow;
  let high = initialHigh;
  let highProbability = (await run(applyValue(inputs, high))).summary.overall_probability_hit_target;

  while (highProbability < targetProbability && high < maximumHigh) {
    low = high;
    high = Math.min(maximumHigh, Math.max(high + step, high * 2));
    highProbability = (await run(applyValue(inputs, high))).summary.overall_probability_hit_target;
  }

  if (highProbability < targetProbability) {
    return {
      optimizeBy,
      targetProbability,
      solvedValue: null,
      delta: null,
      feasible: false,
      achievedProbability: highProbability,
      message: infeasibleMessage(highProbability),
    } satisfies GoalSolverResult;
  }

  for (let iteration = 0; iteration < 16; iteration += 1) {
    const midpoint = (low + high) / 2;
    const probability = (await run(applyValue(inputs, midpoint))).summary.overall_probability_hit_target;
    if (probability >= targetProbability) {
      high = midpoint;
    } else {
      low = midpoint;
    }
  }

  const solvedValue = withRoundedValue(high, step);
  const achievedProbability = (await run(applyValue(inputs, solvedValue))).summary.overall_probability_hit_target;
  const currentValue =
    optimizeBy === "monthly_contribution"
      ? inputs.monthly_contribution
      : optimizeBy === "target_date"
        ? inputs.years
        : optimizeBy === "goal_amount"
          ? inputs.target_amount
          : 0;

  return {
    optimizeBy,
    targetProbability,
    solvedValue,
    delta: solvedValue - currentValue,
    feasible: true,
    achievedProbability,
    message: buildMessage(solvedValue, solvedValue - currentValue),
  } satisfies GoalSolverResult;
}

async function solveMaximumValue(
  inputs: SimulationInputs,
  targetProbability: number,
  optimizeBy: OptimizeBy,
  initialHigh: number,
  maximumHigh: number,
  step: number,
  applyValue: (inputs: SimulationInputs, value: number) => SimulationInputs,
  buildMessage: (value: number) => string,
  infeasibleMessage: (probability: number) => string,
  run: (inputs: SimulationInputs) => Promise<SimulationResponse>,
) {
  const currentProbability = (await run(inputs)).summary.overall_probability_hit_target;
  if (currentProbability < targetProbability) {
    return {
      optimizeBy,
      targetProbability,
      solvedValue: null,
      delta: null,
      feasible: false,
      achievedProbability: currentProbability,
      message: infeasibleMessage(currentProbability),
    } satisfies GoalSolverResult;
  }

  let low = 0;
  let high = initialHigh;
  let highProbability = (await run(applyValue(inputs, high))).summary.overall_probability_hit_target;

  while (highProbability >= targetProbability && high < maximumHigh) {
    low = high;
    high = Math.min(maximumHigh, Math.max(high + step, high * 1.75));
    highProbability = (await run(applyValue(inputs, high))).summary.overall_probability_hit_target;
  }

  for (let iteration = 0; iteration < 16; iteration += 1) {
    const midpoint = (low + high) / 2;
    const probability = (await run(applyValue(inputs, midpoint))).summary.overall_probability_hit_target;
    if (probability >= targetProbability) {
      low = midpoint;
    } else {
      high = midpoint;
    }
  }

  const solvedValue = withRoundedValue(low, step, "down");
  const achievedProbability = (await run(applyValue(inputs, solvedValue))).summary.overall_probability_hit_target;

  return {
    optimizeBy,
    targetProbability,
    solvedValue,
    delta: solvedValue,
    feasible: true,
    achievedProbability,
    message: buildMessage(solvedValue),
  } satisfies GoalSolverResult;
}

async function solveMonthlyContribution(
  inputs: SimulationInputs,
  targetProbability: number,
  run: (inputs: SimulationInputs) => Promise<SimulationResponse>,
) {
  return solveMinimumValue(
    inputs,
    targetProbability,
    "monthly_contribution",
    0,
    Math.max(inputs.monthly_contribution, 250),
    100_000,
    50,
    (currentInputs, value) => ({ ...currentInputs, monthly_contribution: value }),
    (value, delta) =>
      delta > 0
        ? `To reach ${formatPercent(targetProbability)} confidence, save about ${formatCurrency(value)} per month.`
        : `Your current monthly savings pace already supports roughly ${formatPercent(targetProbability)} confidence.`,
    (probability) =>
      `Even materially higher monthly savings do not reach ${formatPercent(targetProbability)} confidence; the plan currently tops out near ${formatPercent(probability)}.`,
    run,
  );
}

async function solveTargetDate(
  inputs: SimulationInputs,
  targetProbability: number,
  run: (inputs: SimulationInputs) => Promise<SimulationResponse>,
) {
  return solveMinimumValue(
    inputs,
    targetProbability,
    "target_date",
    1,
    Math.max(inputs.years, 2),
    60,
    1,
    (currentInputs, value) => ({ ...currentInputs, years: Math.max(1, Math.round(value)) }),
    (value, delta) =>
      delta > 0
        ? `Keeping contributions flat, you likely need about ${Math.round(delta)} more year${Math.round(delta) === 1 ? "" : "s"}, or until ${formatYearsAsDate(Math.round(value))}.`
        : `The current timeline is already consistent with roughly ${formatPercent(targetProbability)} confidence.`,
    (probability) =>
      `Even stretching the goal materially farther out does not reach ${formatPercent(targetProbability)} confidence; the plan still only gets to about ${formatPercent(probability)}.`,
    run,
  );
}

async function solveGoalAmount(
  inputs: SimulationInputs,
  targetProbability: number,
  run: (inputs: SimulationInputs) => Promise<SimulationResponse>,
) {
  const currentProbability = (await run(inputs)).summary.overall_probability_hit_target;
  let low = Math.max(1_000, inputs.target_amount * 0.2);
  let high = inputs.target_amount;

  if (currentProbability >= targetProbability) {
    low = inputs.target_amount;
    high = Math.max(inputs.target_amount * 1.75, inputs.target_amount + 50_000);
    let highProbability = (await run({ ...inputs, target_amount: high })).summary.overall_probability_hit_target;

    while (highProbability >= targetProbability && high < Math.max(inputs.target_amount * 5, inputs.target_amount + 500_000)) {
      low = high;
      high = Math.max(high + 50_000, high * 1.5);
      highProbability = (await run({ ...inputs, target_amount: high })).summary.overall_probability_hit_target;
    }
  } else {
    const lowProbability = (await run({ ...inputs, target_amount: low })).summary.overall_probability_hit_target;
    if (lowProbability < targetProbability) {
      return {
        optimizeBy: "goal_amount",
        targetProbability,
        solvedValue: null,
        delta: null,
        feasible: false,
        achievedProbability: lowProbability,
        message: `Even after cutting the goal materially, the plan still only reaches about ${formatPercent(lowProbability)} confidence.`,
      } satisfies GoalSolverResult;
    }
  }

  for (let iteration = 0; iteration < 16; iteration += 1) {
    const midpoint = (low + high) / 2;
    const probability = (await run({ ...inputs, target_amount: midpoint })).summary.overall_probability_hit_target;
    if (probability >= targetProbability) {
      low = midpoint;
    } else {
      high = midpoint;
    }
  }

  const solvedValue = withRoundedValue(low, 1_000, "down");
  const achievedProbability = (await run({ ...inputs, target_amount: solvedValue })).summary.overall_probability_hit_target;
  const delta = solvedValue - inputs.target_amount;

  return {
    optimizeBy: "goal_amount",
    targetProbability,
    solvedValue,
    delta,
    feasible: true,
    achievedProbability,
    message:
      delta < 0
        ? `Reducing the goal to about ${formatCurrency(solvedValue)} would make the plan materially easier to reach.`
        : `This plan may be able to support a goal closer to ${formatCurrency(solvedValue)} at the same confidence level.`,
  } satisfies GoalSolverResult;
}

async function solveHomePrice(
  inputs: SimulationInputs,
  targetProbability: number,
  run: (inputs: SimulationInputs) => Promise<SimulationResponse>,
) {
  return solveMaximumValue(
    inputs,
    targetProbability,
    "home_price",
    Math.max(inputs.current_savings * 0.5, 50_000),
    Math.max(inputs.current_savings * 4, inputs.target_amount * 2, 250_000),
    1_000,
    (currentInputs, value) => addOneTimeExpense(currentInputs, value, "Home purchase"),
    (value) =>
      `Under the current assumptions, the plan can absorb about ${formatCurrency(value)} of home-purchase cash impact while staying near ${formatPercent(targetProbability)} confidence.`,
    (probability) =>
      `The current plan is already below ${formatPercent(targetProbability)} confidence, so there is no safe additional home-purchase budget right now. Current success is ${formatPercent(probability)}.`,
    run,
  );
}

async function solveOneTimePurchase(
  inputs: SimulationInputs,
  targetProbability: number,
  run: (inputs: SimulationInputs) => Promise<SimulationResponse>,
) {
  return solveMaximumValue(
    inputs,
    targetProbability,
    "one_time_purchase",
    Math.max(inputs.current_savings * 0.4, 10_000),
    Math.max(inputs.current_savings * 3, inputs.target_amount, 150_000),
    500,
    (currentInputs, value) => addOneTimeExpense(currentInputs, value, "One-time purchase"),
    (value) =>
      `You can likely afford about ${formatCurrency(value)} as a one-time purchase without dropping below the ${formatPercent(targetProbability)} threshold.`,
    (probability) =>
      `The plan is already below ${formatPercent(targetProbability)} confidence, so there is no safe additional one-time purchase budget right now. Current success is ${formatPercent(probability)}.`,
    run,
  );
}

async function solveMonthlySpending(
  inputs: SimulationInputs,
  targetProbability: number,
  run: (inputs: SimulationInputs) => Promise<SimulationResponse>,
) {
  return solveMaximumValue(
    inputs,
    targetProbability,
    "monthly_spending",
    Math.max(inputs.recurring_extra_expenses + 250, 250),
    Math.max((inputs.monthly_contribution + 500) * 2, 10_000),
    25,
    (currentInputs, value) => ({ ...currentInputs, recurring_extra_expenses: value }),
    (value) =>
      `To stay near ${formatPercent(targetProbability)} confidence, keep recurring extra spending around ${formatCurrency(value)} per month or less.`,
    (probability) =>
      `The plan is already below ${formatPercent(targetProbability)} confidence before adding more recurring spending. Current success is ${formatPercent(probability)}.`,
    run,
  );
}

export async function solveGoalProbability(
  inputs: SimulationInputs,
  targetProbability: GoalProbabilityTarget,
  optimizeBy: OptimizeBy,
) {
  const analysisInputs = createAnalysisInputs(inputs);
  const run = await createSimulationRunner();

  if (optimizeBy === "monthly_contribution") {
    return solveMonthlyContribution(analysisInputs, targetProbability, run);
  }
  if (optimizeBy === "target_date") {
    return solveTargetDate(analysisInputs, targetProbability, run);
  }
  if (optimizeBy === "goal_amount") {
    return solveGoalAmount(analysisInputs, targetProbability, run);
  }
  if (optimizeBy === "home_price") {
    return solveHomePrice(analysisInputs, targetProbability, run);
  }
  if (optimizeBy === "one_time_purchase") {
    return solveOneTimePurchase(analysisInputs, targetProbability, run);
  }
  return solveMonthlySpending(analysisInputs, targetProbability, run);
}

function buildStatusCopy(baseResult: SimulationResponse, targetProbability: number, stressResults: ScenarioComparisonResult[]) {
  const weakestStress = [...stressResults]
    .filter((item) => item.id !== "current")
    .sort((left, right) => left.summary.overall_probability_hit_target - right.summary.overall_probability_hit_target)[0];
  const firstMilestoneRisk = baseResult.summary.milestone_results.find((item) => item.probability_hit_target < targetProbability);

  if (weakestStress && weakestStress.summary.overall_probability_hit_target + 0.12 < baseResult.summary.overall_probability_hit_target) {
    return {
      headline: "Your plan is viable but vulnerable to an early setback.",
      detail: `The base plan runs at ${formatPercent(baseResult.summary.overall_probability_hit_target)}, but the ${weakestStress.name.toLowerCase()} test drops it to ${formatPercent(weakestStress.summary.overall_probability_hit_target)}.`,
    };
  }

  if (firstMilestoneRisk) {
    return {
      headline: "Your biggest risk is an early milestone miss.",
      detail: `${firstMilestoneRisk.name} only reaches ${formatPercent(firstMilestoneRisk.probability_hit_target)} probability, so the plan is most likely to fail there first.`,
    };
  }

  if (baseResult.summary.overall_probability_hit_target >= targetProbability) {
    return {
      headline: "You are on track.",
      detail: `Your current plan is running at ${formatPercent(baseResult.summary.overall_probability_hit_target)} success, which clears your ${formatPercent(targetProbability)} threshold.`,
    };
  }

  if (baseResult.summary.overall_probability_hit_target >= Math.max(targetProbability - 0.1, 0)) {
    return {
      headline: "This plan is borderline.",
      detail: `Your current plan has a ${formatPercent(baseResult.summary.overall_probability_hit_target)} chance of success. A modest savings bump or timeline extension should close the gap.`,
    };
  }

  return {
    headline: "You may need to save more or ease the target.",
    detail: `Your current plan only reaches ${formatPercent(baseResult.summary.overall_probability_hit_target)} success, with a ${formatPercent(baseResult.summary.shortfall_probability)} chance of finishing short.`,
  };
}

type LeverCandidate = {
  id: string;
  label: string;
  optimizeBy: OptimizeBy | "preset";
  burdenScore: number;
  inputs: SimulationInputs;
  detail: string;
};

function buildLeverCandidates(inputs: SimulationInputs): LeverCandidate[] {
  return [
    {
      id: "save-100",
      label: "Increase savings by $100/month",
      optimizeBy: "monthly_contribution",
      burdenScore: 1,
      inputs: { ...inputs, monthly_contribution: inputs.monthly_contribution + 100 },
      detail: "Adds a modest monthly savings increase.",
    },
    {
      id: "save-250",
      label: "Increase savings by $250/month",
      optimizeBy: "monthly_contribution",
      burdenScore: 2,
      inputs: { ...inputs, monthly_contribution: inputs.monthly_contribution + 250 },
      detail: "Adds a meaningful monthly savings increase.",
    },
    {
      id: "delay-1-year",
      label: "Delay the target by 1 year",
      optimizeBy: "target_date",
      burdenScore: 1,
      inputs: { ...inputs, years: inputs.years + 1 },
      detail: "Extends the runway without changing monthly cash flow.",
    },
    {
      id: "delay-2-years",
      label: "Delay the target by 2 years",
      optimizeBy: "target_date",
      burdenScore: 2,
      inputs: { ...inputs, years: inputs.years + 2 },
      detail: "Extends the runway more aggressively.",
    },
    {
      id: "reduce-goal-5",
      label: "Reduce the goal by 5%",
      optimizeBy: "goal_amount",
      burdenScore: 1,
      inputs: { ...inputs, target_amount: inputs.target_amount * 0.95 },
      detail: "Slightly lowers the ending target.",
    },
    {
      id: "reduce-goal-10",
      label: "Reduce the goal by 10%",
      optimizeBy: "goal_amount",
      burdenScore: 2,
      inputs: { ...inputs, target_amount: inputs.target_amount * 0.9 },
      detail: "Meaningfully lowers the ending target.",
    },
    {
      id: "reduce-spending-100",
      label: "Reduce extra spending by $100/month",
      optimizeBy: "monthly_spending",
      burdenScore: 1,
      inputs: { ...inputs, recurring_extra_expenses: Math.max(0, inputs.recurring_extra_expenses - 100) },
      detail: "Tightens recurring discretionary spending.",
    },
    {
      id: "conservative-preset",
      label: "Use more conservative assumptions",
      optimizeBy: "preset",
      burdenScore: 1.5,
      inputs: {
        ...inputs,
        preset: "conservative",
        ...simulationPresetDefaults.conservative,
      },
      detail: "Shows what the plan looks like with lower expected returns.",
    },
  ];
}

async function buildBestLevers(
  inputs: SimulationInputs,
  baseResult: SimulationResponse,
  run: (inputs: SimulationInputs) => Promise<SimulationResponse>,
): Promise<LeverRecommendation[]> {
  const candidates = buildLeverCandidates(inputs);
  const results = await Promise.all(
    candidates.map(async (candidate) => {
      const response = await run(candidate.inputs);
      return {
        id: candidate.id,
        label: candidate.label,
        optimizeBy: candidate.optimizeBy,
        burdenScore: candidate.burdenScore,
        probabilityDelta: response.summary.overall_probability_hit_target - baseResult.summary.overall_probability_hit_target,
        resultingProbability: response.summary.overall_probability_hit_target,
        detail: `${candidate.detail} This moves success to ${formatPercent(response.summary.overall_probability_hit_target)}.`,
        inputs: candidate.inputs,
      } satisfies LeverRecommendation;
    }),
  );

  return results
    .sort((left, right) => {
      const leftScore = left.probabilityDelta / Math.max(left.burdenScore, 0.5);
      const rightScore = right.probabilityDelta / Math.max(right.burdenScore, 0.5);
      return rightScore - leftScore;
    })
    .slice(0, 4);
}

function planAlternativeFromResult(
  id: PlanAlternative["id"],
  label: string,
  description: string,
  inputs: SimulationInputs,
  result: SimulationResponse,
): PlanAlternative {
  return {
    id,
    label,
    description,
    probability: result.summary.overall_probability_hit_target,
    monthlyContribution: inputs.monthly_contribution,
    years: inputs.years,
    targetAmount: inputs.target_amount,
    recurringExtraSpending: inputs.recurring_extra_expenses,
    preset: inputs.preset,
  };
}

async function buildPlanAlternatives(
  inputs: SimulationInputs,
  targetProbability: number,
  run: (inputs: SimulationInputs) => Promise<SimulationResponse>,
  bestLevers: LeverRecommendation[],
): Promise<PlanAlternative[]> {
  const currentResult = await run(inputs);
  const current = planAlternativeFromResult("current", "Current plan", "Your exact current assumptions.", inputs, currentResult);

  const balancedLever =
    bestLevers.find((item) => item.resultingProbability >= targetProbability) ?? bestLevers[0] ?? null;
  const stretchLever = bestLevers.find((item) => item.optimizeBy === "monthly_contribution") ?? bestLevers[0] ?? null;

  const safestInputs = {
    ...cloneSimulationInputs(inputs),
    preset: "conservative" as const,
    ...simulationPresetDefaults.conservative,
    monthly_contribution: Math.max(inputs.monthly_contribution + 100, stretchLever?.inputs.monthly_contribution ?? inputs.monthly_contribution),
    recurring_extra_expenses: Math.min(inputs.recurring_extra_expenses, bestLevers.find((item) => item.optimizeBy === "monthly_spending")?.inputs.recurring_extra_expenses ?? inputs.recurring_extra_expenses),
    years: Math.max(inputs.years + 1, balancedLever?.inputs.years ?? inputs.years),
  };
  const safestResult = await run(safestInputs);
  const balancedInputs = balancedLever ? balancedLever.inputs : inputs;
  const balancedResult = await run(balancedInputs);
  const stretchInputs = stretchLever ? stretchLever.inputs : inputs;
  const stretchResult = await run(stretchInputs);

  return [
    current,
    planAlternativeFromResult(
      "safest",
      "Safest plan",
      "More conservative assumptions plus a stronger cushion.",
      safestInputs,
      safestResult,
    ),
    planAlternativeFromResult(
      "balanced",
      "Balanced plan",
      "The lightest reasonable change that most improves the path.",
      balancedInputs,
      balancedResult,
    ),
    planAlternativeFromResult(
      "stretch",
      "Stretch plan",
      "A higher-upside version that still improves the current base plan.",
      stretchInputs,
      stretchResult,
    ),
  ];
}

function buildRiskSummary(
  baseResult: SimulationResponse,
  bestLevers: LeverRecommendation[],
  targetProbability: number,
) {
  const firstMilestoneRisk = baseResult.summary.milestone_results.find(
    (item) => item.probability_hit_target < targetProbability,
  );
  if (firstMilestoneRisk) {
    return {
      biggestRisk: `${firstMilestoneRisk.name} is the first likely failure point at ${formatPercent(firstMilestoneRisk.probability_hit_target)} success.`,
      firstFailurePoint: firstMilestoneRisk.name,
    };
  }

  if (baseResult.summary.probability_breaching_reserve_floor > 0.2) {
    return {
      biggestRisk: `There is a ${formatPercent(baseResult.summary.probability_breaching_reserve_floor)} chance of breaching the reserve floor.`,
      firstFailurePoint: "Reserve floor",
    };
  }

  if (baseResult.summary.shortfall_probability > 0.2) {
    return {
      biggestRisk: `The main risk is finishing short by a median of ${formatCurrency(baseResult.summary.median_shortfall_amount)} when the plan misses.`,
      firstFailurePoint: "Final goal",
    };
  }

  return {
    biggestRisk: bestLevers[0]
      ? `The strongest lever is ${bestLevers[0].label.toLowerCase()}.`
      : "No major single-point risk stands out under the current assumptions.",
    firstFailurePoint: baseResult.summary.first_failing_milestone_name ?? "No clear early failure point",
  };
}

export async function buildPlannerAnalysis(
  inputs: SimulationInputs,
  targetProbability: GoalProbabilityTarget,
  optimizeBy: OptimizeBy,
): Promise<PlannerAnalysis> {
  const analysisInputs = createAnalysisInputs(inputs);
  const run = await createSimulationRunner();
  const stressResults = await buildScenarioComparison(analysisInputs);
  const baseResult = stressResults.find((item) => item.id === "current")
    ? await run(analysisInputs)
    : await run(analysisInputs);

  const [monthlySolver, targetDateSolver, goalAmountSolver, homePriceSolver, purchaseSolver, spendingSolver] =
    await Promise.all([
      solveMonthlyContribution(analysisInputs, targetProbability, run),
      solveTargetDate(analysisInputs, targetProbability, run),
      solveGoalAmount(analysisInputs, targetProbability, run),
      solveHomePrice(analysisInputs, targetProbability, run),
      solveOneTimePurchase(analysisInputs, targetProbability, run),
      solveMonthlySpending(analysisInputs, targetProbability, run),
    ]);

  const sensitivityVariants = await Promise.all([
    run({ ...analysisInputs, monthly_contribution: analysisInputs.monthly_contribution + 100 }),
    run({ ...analysisInputs, years: analysisInputs.years + 1 }),
    run({ ...analysisInputs, recurring_extra_expenses: analysisInputs.recurring_extra_expenses + 100 }),
    run({ ...analysisInputs, target_amount: analysisInputs.target_amount * 0.95 }),
  ]);

  const sensitivityInsights: SensitivityInsight[] = [
    {
      id: "plus-100-contribution",
      label: "+$100/month saved",
      probabilityDelta:
        sensitivityVariants[0].summary.overall_probability_hit_target - baseResult.summary.overall_probability_hit_target,
      detail: `Adding $100 per month moves success to ${formatPercent(
        sensitivityVariants[0].summary.overall_probability_hit_target,
      )}.`,
    },
    {
      id: "plus-1-year",
      label: "+1 year of runway",
      probabilityDelta:
        sensitivityVariants[1].summary.overall_probability_hit_target - baseResult.summary.overall_probability_hit_target,
      detail: `Extending the target by one year moves success to ${formatPercent(
        sensitivityVariants[1].summary.overall_probability_hit_target,
      )}.`,
    },
    {
      id: "less-spending",
      label: "-$100/month spending",
      probabilityDelta:
        baseResult.summary.overall_probability_hit_target - sensitivityVariants[2].summary.overall_probability_hit_target,
      detail: `If spending rises by $100 per month, success falls to ${formatPercent(
        sensitivityVariants[2].summary.overall_probability_hit_target,
      )}.`,
    },
    {
      id: "smaller-goal",
      label: "-5% goal amount",
      probabilityDelta:
        sensitivityVariants[3].summary.overall_probability_hit_target - baseResult.summary.overall_probability_hit_target,
      detail: `Reducing the goal by 5% moves success to ${formatPercent(
        sensitivityVariants[3].summary.overall_probability_hit_target,
      )}.`,
    },
  ];

  const biggestImpact =
    sensitivityInsights.length > 0
      ? [...sensitivityInsights].sort((left, right) => Math.abs(right.probabilityDelta) - Math.abs(left.probabilityDelta))[0]
      : null;

  const bestLevers = await buildBestLevers(analysisInputs, baseResult, run);
  const planAlternatives = await buildPlanAlternatives(analysisInputs, targetProbability, run, bestLevers);
  const riskSummary = buildRiskSummary(baseResult, bestLevers, targetProbability);
  const statusCopy = buildStatusCopy(baseResult, targetProbability, stressResults);

  const recommendations: PlannerRecommendation[] = [
    {
      id: "status",
      optimizeBy: "status",
      title: "Current status",
      detail: statusCopy.detail,
    },
    {
      id: "monthly-contribution",
      optimizeBy: "monthly_contribution",
      title: "Increase savings",
      detail: monthlySolver.message,
    },
    {
      id: "timeline",
      optimizeBy: "target_date",
      title: "Delay the timeline",
      detail: targetDateSolver.message,
    },
    {
      id: "goal",
      optimizeBy: "goal_amount",
      title: "Reduce the goal",
      detail: goalAmountSolver.message,
    },
    {
      id: "safest",
      optimizeBy: "safest",
      title: "Safest version of the plan",
      detail: `The safest plan in the comparison table reaches ${formatPercent(planAlternatives[1]?.probability ?? baseResult.summary.overall_probability_hit_target)} success with more cautious assumptions and a stronger cushion.`,
    },
  ];

  const solverResults = [monthlySolver, targetDateSolver, goalAmountSolver, homePriceSolver, purchaseSolver, spendingSolver];
  const primarySolver =
    optimizeBy === "monthly_contribution"
      ? monthlySolver
      : optimizeBy === "target_date"
        ? targetDateSolver
        : optimizeBy === "goal_amount"
          ? goalAmountSolver
          : optimizeBy === "home_price"
            ? homePriceSolver
            : optimizeBy === "one_time_purchase"
              ? purchaseSolver
              : spendingSolver;

  return {
    primarySolver,
    solverResults,
    recommendations,
    sensitivityInsights,
    biggestImpact,
    bestLevers,
    planAlternatives,
    biggestRisk: riskSummary.biggestRisk,
    firstFailurePoint: riskSummary.firstFailurePoint,
    statusHeadline: statusCopy.headline,
    statusDetail: statusCopy.detail,
  };
}

export async function buildScenarioComparison(inputs: SimulationInputs): Promise<ScenarioComparisonResult[]> {
  const analysisInputs = createAnalysisInputs(inputs);
  const run = await createSimulationRunner();

  const scenarios: Array<Pick<ScenarioComparisonResult, "id" | "name" | "description"> & { inputs: SimulationInputs }> = [
    {
      id: "current",
      name: "Current plan",
      description: "Your current assumptions without any extra stress overlay.",
      inputs: { ...cloneSimulationInputs(analysisInputs), stress_test_mode: "none" },
    },
    {
      id: "early_recession",
      name: "Early recession",
      description: "A downturn hits near the start of the plan, when balances are still building.",
      inputs: stressScenarioInput(analysisInputs, "early_recession"),
    },
    {
      id: "clustered_downturn",
      name: "Clustered downturn",
      description: "Negative-return years arrive in a cluster instead of being evenly spread out.",
      inputs: stressScenarioInput(analysisInputs, "clustered_downturn"),
    },
    {
      id: "job_loss",
      name: "Job loss / income hit",
      description: "Income takes a temporary hit and contributions pause early in the plan.",
      inputs: stressScenarioInput(analysisInputs, "job_loss"),
    },
    {
      id: "market_and_expense_shock",
      name: "Market drop + expense spike",
      description: "A market setback lands at the same time as higher near-term expenses.",
      inputs: stressScenarioInput(analysisInputs, "market_and_expense_shock"),
    },
  ];

  const results = await Promise.all(
    scenarios.map(async (scenario) => {
      const response = await run(scenario.inputs);
      return {
        id: scenario.id,
        name: scenario.name,
        description: scenario.description,
        inputs: scenario.inputs,
        summary: {
          final_p10: response.summary.final_p10,
          final_p50: response.summary.final_p50,
          final_p90: response.summary.final_p90,
          overall_probability_hit_target: response.summary.overall_probability_hit_target,
          shortfall_probability: response.summary.shortfall_probability,
          probability_breaching_reserve_floor: response.summary.probability_breaching_reserve_floor,
        },
      } satisfies ScenarioComparisonResult;
    }),
  );

  return results;
}

export function createSavedSimulationScenario(result: SimulationResponse, existingCount: number): SavedSimulationScenario {
  const timestamp = new Date().toISOString();
  const name = `Scenario ${existingCount + 1}`;
  return {
    id: `${timestamp}-${existingCount + 1}`,
    name,
    createdAt: timestamp,
    inputs: {
      preset: result.inputs.preset,
      years: result.inputs.years,
      monthly_contribution: result.inputs.monthly_contribution,
      target_amount: result.inputs.target_amount,
    },
    summary: {
      final_p10: result.summary.final_p10,
      final_p50: result.summary.final_p50,
      final_p90: result.summary.final_p90,
      overall_probability_hit_target: result.summary.overall_probability_hit_target,
    },
  };
}

export function saveScenarioSnapshot(
  scenarios: SavedSimulationScenario[],
  nextScenario: SavedSimulationScenario,
): SavedSimulationScenario[] {
  return [nextScenario, ...scenarios].slice(0, 4);
}

export function buildScenarioComparisonHeadline(
  scenarios: SavedSimulationScenario[] | ScenarioComparisonResult[],
) {
  if (scenarios.length < 2) {
    return "Run the stress tests to see which version of the plan is safest.";
  }

  const strongest = [...scenarios].sort(
    (left, right) => right.summary.overall_probability_hit_target - left.summary.overall_probability_hit_target,
  )[0];
  return `${strongest.name} currently has the strongest probability of success at ${formatPercent(
    strongest.summary.overall_probability_hit_target,
  )}.`;
}

export function buildAssumptionNotes(inputs: SimulationInputs) {
  const notes = [
    `Contribution growth: ${formatContributionGrowth(inputs.annual_contribution_growth)}`,
    inputs.inflation_adjust_target ? "Goal is inflation-adjusted." : "Goal is nominal.",
  ];

  if (inputs.annual_salary_growth) {
    notes.push(`Salary growth: ${(inputs.annual_salary_growth * 100).toFixed(1)}%.`);
  }
  if (inputs.recurring_extra_expenses > 0) {
    notes.push(`Extra recurring spending: ${formatCurrency(inputs.recurring_extra_expenses)}/month.`);
  }
  if (inputs.minimum_reserve_floor > 0) {
    notes.push(`Reserve floor: ${formatCompactCurrency(inputs.minimum_reserve_floor)}.`);
  }
  if (inputs.max_drawdown_tolerance !== null) {
    notes.push(`Drawdown tolerance: ${formatPercent(inputs.max_drawdown_tolerance)}.`);
  }
  if (inputs.contribution_pause_periods.length > 0) {
    notes.push(`${inputs.contribution_pause_periods.length} contribution pause period${inputs.contribution_pause_periods.length === 1 ? "" : "s"} included.`);
  }
  if (inputs.temporary_expense_phases.length > 0) {
    notes.push(`${inputs.temporary_expense_phases.length} temporary expense phase${inputs.temporary_expense_phases.length === 1 ? "" : "s"} included.`);
  }
  if (inputs.milestones.length > 0) {
    notes.push(`${inputs.milestones.length} milestone${inputs.milestones.length === 1 ? "" : "s"} tracked.`);
  }
  if (inputs.stress_test_mode !== "none") {
    notes.push(`Active stress mode: ${inputs.stress_test_mode.replaceAll("_", " ")}.`);
  }

  return notes;
}
