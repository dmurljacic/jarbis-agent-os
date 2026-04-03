/**
 * Shared Monte Carlo decision-engine helpers for agent-facing planning work.
 *
 * The simulator remains the advanced UI, but Oscar and Bob can call these
 * functions from server workflows without reimplementing request shaping.
 */
import type {
  HomeAffordabilityRequest,
  HomeAffordabilityResponse,
  RetirementGuideRequest,
  RetirementGuideResponse,
  SimulationInputs,
  SimulationResponse,
} from "@/lib/simulation";

export type LargePurchaseEvaluationInput = {
  currentSavings: number;
  monthlyContribution: number;
  purchaseAmount: number;
  years: number;
  targetAmount: number;
  minimumReserveFloor?: number;
  annualReturnMean?: number;
  annualReturnVolatility?: number;
  annualInflationMean?: number;
  annualInflationVolatility?: number;
  stressTestMode?: SimulationInputs["stress_test_mode"];
  simulations?: number;
  seed?: number | null;
};

export type ProjectCostEvaluationInput = {
  currentSavings: number;
  monthlyContribution: number;
  projectCost: number;
  years: number;
  targetAmount: number;
  recurringMonthlyProjectCost?: number;
  minimumReserveFloor?: number;
  annualReturnMean?: number;
  annualReturnVolatility?: number;
  annualInflationMean?: number;
  annualInflationVolatility?: number;
  stressTestMode?: SimulationInputs["stress_test_mode"];
  simulations?: number;
  seed?: number | null;
};

const backendBaseUrl = process.env.JARBIS_BACKEND_URL?.trim() || "http://127.0.0.1:8000";

export class MonteCarloEngineError extends Error {
  status: number;

  constructor(message: string, status = 500) {
    super(message);
    this.status = status;
  }
}

function logEvent(message: string, metadata?: Record<string, unknown>) {
  const payload = metadata ? ` ${JSON.stringify(metadata)}` : "";
  console.info(`[monte-carlo-engine] ${message}${payload}`);
}

async function postToBackend<TResponse>(path: string, payload: unknown): Promise<TResponse> {
  const response = await fetch(`${backendBaseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
    cache: "no-store",
  });

  const text = await response.text();
  let parsed: unknown = {};

  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { error: text || "Monte Carlo engine request failed." };
  }

  if (!response.ok) {
    const errorPayload = parsed as { error?: string; detail?: string };
    throw new MonteCarloEngineError(
      errorPayload.error || errorPayload.detail || `Monte Carlo engine request failed with status ${response.status}.`,
      response.status,
    );
  }

  return parsed as TResponse;
}

export async function evaluatePlan(inputs: SimulationInputs) {
  logEvent("Evaluating general plan.", {
    years: inputs.years,
    targetAmount: inputs.target_amount,
    preset: inputs.preset,
  });
  return postToBackend<SimulationResponse>("/api/simulate", inputs);
}

export async function evaluateHomePurchase(plan: HomeAffordabilityRequest) {
  logEvent("Evaluating home purchase.", {
    homePrice: plan.home_price,
    targetSuccessProbability: plan.target_success_probability,
  });
  return postToBackend<HomeAffordabilityResponse>("/api/simulate/home-affordability", plan);
}

export async function evaluateRetirementPlan(plan: RetirementGuideRequest) {
  logEvent("Evaluating retirement plan.", {
    currentAge: plan.current_age,
    targetRetirementAge: plan.target_retirement_age,
  });
  return postToBackend<RetirementGuideResponse>("/api/simulate/retirement-guide", plan);
}

export async function evaluateLargePurchase(input: LargePurchaseEvaluationInput) {
  const payload: SimulationInputs = {
    current_savings: input.currentSavings,
    monthly_contribution: input.monthlyContribution,
    annual_contribution_growth: 0,
    annual_salary_growth: 0,
    annual_income: null,
    annual_expenses: null,
    recurring_extra_expenses: 0,
    target_amount: input.targetAmount,
    years: input.years,
    simulations: input.simulations || 400,
    annual_return_mean: input.annualReturnMean ?? 0.07,
    annual_return_volatility: input.annualReturnVolatility ?? 0.14,
    annual_inflation_mean: input.annualInflationMean ?? 0.025,
    annual_inflation_volatility: input.annualInflationVolatility ?? 0.01,
    inflation_adjust_target: true,
    minimum_reserve_floor: input.minimumReserveFloor ?? 15_000,
    max_drawdown_tolerance: null,
    reserve_floor_is_hard_constraint: false,
    one_time_shocks: [
      {
        year: 1,
        amount: input.purchaseAmount,
        probability: 1,
        label: "Large purchase",
      },
    ],
    one_time_bonuses: [],
    contribution_pause_periods: [],
    temporary_expense_phases: [],
    milestones: [],
    stress_test_mode: input.stressTestMode || "early_recession",
    preset: "balanced",
    seed: input.seed ?? null,
  };

  logEvent("Evaluating large purchase.", {
    purchaseAmount: input.purchaseAmount,
    years: input.years,
  });
  return evaluatePlan(payload);
}

export async function evaluateProjectCost(input: ProjectCostEvaluationInput) {
  const payload: SimulationInputs = {
    current_savings: input.currentSavings,
    monthly_contribution: input.monthlyContribution,
    annual_contribution_growth: 0,
    annual_salary_growth: 0,
    annual_income: null,
    annual_expenses: null,
    recurring_extra_expenses: input.recurringMonthlyProjectCost ? input.recurringMonthlyProjectCost * 12 : 0,
    target_amount: input.targetAmount,
    years: input.years,
    simulations: input.simulations || 400,
    annual_return_mean: input.annualReturnMean ?? 0.06,
    annual_return_volatility: input.annualReturnVolatility ?? 0.14,
    annual_inflation_mean: input.annualInflationMean ?? 0.025,
    annual_inflation_volatility: input.annualInflationVolatility ?? 0.01,
    inflation_adjust_target: true,
    minimum_reserve_floor: input.minimumReserveFloor ?? 15_000,
    max_drawdown_tolerance: null,
    reserve_floor_is_hard_constraint: false,
    one_time_shocks: [
      {
        year: 1,
        amount: input.projectCost,
        probability: 1,
        label: "Project cost",
      },
    ],
    one_time_bonuses: [],
    contribution_pause_periods: [],
    temporary_expense_phases: [],
    milestones: [],
    stress_test_mode: input.stressTestMode || "market_and_expense_shock",
    preset: "balanced",
    seed: input.seed ?? null,
  };

  logEvent("Evaluating project cost.", {
    projectCost: input.projectCost,
    recurringMonthlyProjectCost: input.recurringMonthlyProjectCost || 0,
  });
  return evaluatePlan(payload);
}
