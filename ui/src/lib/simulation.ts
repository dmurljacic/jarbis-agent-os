export type SimulationPreset = "conservative" | "balanced" | "growth" | "aggressive";

export type SimulationInputs = {
  current_savings: number;
  monthly_contribution: number;
  annual_contribution_growth: number;
  annual_salary_growth: number;
  annual_income: number | null;
  annual_expenses: number | null;
  recurring_extra_expenses: number;
  target_amount: number;
  years: number;
  simulations: number;
  annual_return_mean: number;
  annual_return_volatility: number;
  annual_inflation_mean: number;
  annual_inflation_volatility: number;
  inflation_adjust_target: boolean;
  minimum_reserve_floor: number;
  max_drawdown_tolerance: number | null;
  reserve_floor_is_hard_constraint: boolean;
  one_time_shocks: Array<{
    year: number;
    amount: number;
    probability: number;
    label: string | null;
  }>;
  one_time_bonuses: Array<{
    year: number;
    amount: number;
    probability: number;
    label: string | null;
  }>;
  contribution_pause_periods: Array<{
    start_year: number;
    end_year: number;
    contribution_multiplier: number;
    label: string | null;
  }>;
  temporary_expense_phases: Array<{
    start_year: number;
    end_year: number;
    annual_amount: number;
    label: string | null;
  }>;
  milestones: Array<{
    name: string;
    target_amount: number;
    target_year: number;
  }>;
  stress_test_mode: "none" | "early_recession" | "clustered_downturn" | "job_loss" | "market_and_expense_shock";
  preset: SimulationPreset;
  seed: number | null;
};

export type SimulationYearResult = {
  year: number;
  p10: number;
  p25: number;
  p50: number;
  p75: number;
  p90: number;
  probability_hit_target: number;
};

export type SimulationSummary = {
  final_p10: number;
  final_p25: number;
  final_p50: number;
  final_p75: number;
  final_p90: number;
  overall_probability_hit_target: number;
  probability_hit_target_only: number;
  probability_preserving_reserve_floor: number;
  probability_ending_above_zero: number;
  probability_within_drawdown_tolerance: number | null;
  shortfall_probability: number;
  median_shortfall_amount: number;
  probability_breaching_reserve_floor: number;
  median_max_drawdown: number;
  target_amount_at_horizon_p50: number;
  assumptions_used: Record<string, number | string | boolean | null>;
  ending_value_histogram: Array<{
    start: number;
    end: number;
    count: number;
    probability: number;
  }>;
  downside_path: Array<{
    year: number;
    balance: number;
  }>;
  milestone_results: Array<{
    name: string;
    target_year: number;
    target_amount: number;
    probability_hit_target: number;
    median_balance_at_target: number;
    median_shortfall_if_missed: number;
  }>;
  first_failing_milestone_name: string | null;
  first_failing_milestone_probability: number | null;
  warnings: string[];
};

export type SimulationResponse = {
  inputs: SimulationInputs;
  yearly_results: SimulationYearResult[];
  summary: SimulationSummary;
};

export type HomeAffordabilityRequest = {
  home_price: number;
  down_payment_amount: number | null;
  down_payment_percent: number | null;
  mortgage_interest_rate: number;
  loan_term_years: number;
  property_tax_annual: number | null;
  homeowners_insurance_annual: number | null;
  monthly_hoa: number;
  monthly_maintenance_reserve: number | null;
  closing_costs: number | null;
  moving_furnishing_costs: number;
  immediate_repair_costs: number;
  household_gross_monthly_income: number;
  existing_monthly_debt_payments: number;
  current_liquid_savings: number;
  emergency_fund_target_floor: number;
  expected_income_growth: number;
  partner_monthly_contribution: number;
  monthly_non_housing_living_costs: number | null;
  optional_expense_phases: Array<{
    start_year: number;
    end_year: number;
    monthly_amount: number;
    label: string | null;
  }>;
  planning_horizon_years: number;
  long_term_goal_amount: number | null;
  target_success_probability: number;
  preset: SimulationPreset;
  annual_return_mean: number | null;
  annual_return_volatility: number | null;
  annual_inflation_mean: number | null;
  annual_inflation_volatility: number | null;
  simulations: number;
  seed: number | null;
};

export type HomeAffordabilityResponse = {
  simulation_type: "home_affordability";
  summary: {
    verdict: "safe_to_buy_now" | "affordable_but_tight" | "borderline" | "not_safe_yet";
    headline: string;
    detail: string;
  };
  affordability_metrics: {
    home_price: number;
    down_payment_amount: number;
    down_payment_percent: number;
    loan_amount: number;
    monthly_principal_and_interest: number;
    monthly_property_tax: number;
    monthly_homeowners_insurance: number;
    monthly_hoa: number;
    monthly_maintenance_reserve: number;
    monthly_total_housing_cost: number;
    cash_required_to_close: number;
    post_close_cash_remaining: number;
    front_end_housing_ratio: number;
    back_end_debt_to_income_ratio: number;
    reserve_months_remaining: number;
    monthly_non_housing_living_costs: number;
    monthly_cashflow_after_purchase: number;
  };
  simulation_metrics: {
    probability_preserving_emergency_reserve: number;
    probability_staying_solvent: number;
    probability_hitting_long_term_goal: number;
    probability_breaching_reserve_floor: number;
    shortfall_probability: number;
    median_shortfall_amount: number;
    downside_case_ending_liquid_balance: number;
    median_ending_liquid_balance: number;
    upside_case_ending_liquid_balance: number;
    weakest_stress_case: string | null;
    stress_test_results: Array<{
      id: "current" | "early_recession" | "clustered_downturn" | "job_loss" | "market_and_expense_shock";
      name: string;
      description: string;
      probability_preserving_reserve: number;
      probability_staying_solvent: number;
      probability_hitting_long_term_goal: number;
      median_ending_liquid_balance: number;
      downside_case_ending_liquid_balance: number;
      upside_case_ending_liquid_balance: number;
    }>;
  };
  risk_analysis: {
    biggest_risk: string;
    first_likely_failure_point: string;
    best_case_interpretation: string;
    base_case_interpretation: string;
    downside_case_interpretation: string;
  };
  recommendations: Array<{
    label: string;
    detail: string;
  }>;
  alternative_plans: Array<{
    id: "current" | "safest" | "balanced" | "stretch";
    label: string;
    description: string;
    home_price: number;
    down_payment_amount: number;
    monthly_total_housing_cost: number;
    cash_required_to_close: number;
    post_close_cash_remaining: number;
    probability_preserving_reserve: number;
    probability_hitting_long_term_goal: number;
    verdict: string;
  }>;
  assumptions_used: Record<string, string | number | boolean | null>;
  estimated_inputs: string[];
  warnings: string[];
  core_simulation: SimulationResponse;
};

export type RetirementGuideRequest = {
  current_age: number;
  target_retirement_age: number;
  current_retirement_savings: number;
  monthly_retirement_contribution: number;
  annual_income: number;
  desired_retirement_spending_monthly: number;
  employer_match_rate: number;
  salary_growth: number;
  contribution_growth: number;
  inflation: number | null;
  expected_return: number | null;
  volatility: number | null;
  social_security_monthly_estimate: number;
  pension_monthly_income: number;
  taxable_account_balance: number;
  monthly_healthcare_cost_estimate: number;
  one_time_retirement_goals: Array<{
    target_age: number;
    amount: number;
    label: string | null;
  }>;
  part_time_retirement_income_monthly: number;
  emergency_reserve_target: number;
  life_expectancy_age: number;
  withdrawal_rate: number;
  target_success_probability: number;
  preset: SimulationPreset;
  simulations: number;
  seed: number | null;
};

export type RetirementGuideResponse = {
  simulation_type: "retirement_guide";
  summary: {
    verdict: "on_track" | "borderline" | "behind_target" | "early_retirement_tight";
    headline: string;
    detail: string;
  };
  readiness_metrics: {
    projected_savings_at_retirement: number;
    inflation_adjusted_retirement_target: number;
    estimated_monthly_retirement_income: number;
    estimated_monthly_withdrawal_amount: number;
    years_portfolio_is_projected_to_last: number;
    probability_of_retirement_success: number;
    downside_retirement_outcome: number;
    best_retirement_age_under_current_plan: number;
    monthly_savings_change_needed: number;
    target_retirement_age: number;
  };
  simulation_metrics: {
    probability_of_retirement_success: number;
    downside_retirement_balance: number;
    median_retirement_balance: number;
    upside_retirement_balance: number;
    downside_ending_balance: number;
    median_ending_balance: number;
    upside_ending_balance: number;
    weakest_stress_case: string | null;
    stress_test_results: Array<{
      id: "current" | "early_recession" | "clustered_downturn" | "job_loss" | "market_and_expense_shock";
      name: string;
      description: string;
      probability_of_success: number;
      retirement_balance_p50: number;
      ending_balance_p10: number;
      ending_balance_p50: number;
      ending_balance_p90: number;
    }>;
  };
  risk_analysis: {
    biggest_risk: string;
    safest_version_of_plan: string;
    best_case_interpretation: string;
    base_case_interpretation: string;
    downside_case_interpretation: string;
  };
  recommendations: Array<{
    label: string;
    detail: string;
  }>;
  alternative_plans: Array<{
    id: "current" | "safest" | "balanced" | "stretch";
    label: string;
    description: string;
    retirement_age: number;
    monthly_contribution: number;
    desired_spending_monthly: number;
    probability_of_success: number;
    projected_savings_at_retirement: number;
    verdict: string;
  }>;
  assumptions_used: Record<string, string | number | boolean | null>;
  warnings: string[];
};

export const defaultHomeAffordabilityForm: HomeAffordabilityRequest = {
  home_price: 700_000,
  down_payment_amount: null,
  down_payment_percent: 0.2,
  mortgage_interest_rate: 0.0675,
  loan_term_years: 30,
  property_tax_annual: null,
  homeowners_insurance_annual: null,
  monthly_hoa: 0,
  monthly_maintenance_reserve: null,
  closing_costs: null,
  moving_furnishing_costs: 15_000,
  immediate_repair_costs: 10_000,
  household_gross_monthly_income: 14_000,
  existing_monthly_debt_payments: 750,
  current_liquid_savings: 220_000,
  emergency_fund_target_floor: 40_000,
  expected_income_growth: 0.03,
  partner_monthly_contribution: 0,
  monthly_non_housing_living_costs: null,
  optional_expense_phases: [],
  planning_horizon_years: 10,
  long_term_goal_amount: null,
  target_success_probability: 0.75,
  preset: "balanced",
  annual_return_mean: null,
  annual_return_volatility: null,
  annual_inflation_mean: null,
  annual_inflation_volatility: null,
  simulations: 5000,
  seed: 42,
};

export const defaultRetirementGuideForm: RetirementGuideRequest = {
  current_age: 38,
  target_retirement_age: 62,
  current_retirement_savings: 280_000,
  monthly_retirement_contribution: 1_800,
  annual_income: 165_000,
  desired_retirement_spending_monthly: 6_500,
  employer_match_rate: 0.04,
  salary_growth: 0.03,
  contribution_growth: 0.02,
  inflation: null,
  expected_return: null,
  volatility: null,
  social_security_monthly_estimate: 2_400,
  pension_monthly_income: 0,
  taxable_account_balance: 90_000,
  monthly_healthcare_cost_estimate: 900,
  one_time_retirement_goals: [],
  part_time_retirement_income_monthly: 0,
  emergency_reserve_target: 30_000,
  life_expectancy_age: 90,
  withdrawal_rate: 0.04,
  target_success_probability: 0.8,
  preset: "balanced",
  simulations: 5000,
  seed: 42,
};

export const defaultSimulationForm: SimulationInputs = {
  current_savings: 85000,
  monthly_contribution: 1800,
  annual_contribution_growth: 0.03,
  annual_salary_growth: 0.03,
  annual_income: null,
  annual_expenses: null,
  recurring_extra_expenses: 0,
  target_amount: 250000,
  years: 10,
  simulations: 10000,
  annual_return_mean: 0.065,
  annual_return_volatility: 0.12,
  annual_inflation_mean: 0.025,
  annual_inflation_volatility: 0.01,
  inflation_adjust_target: true,
  minimum_reserve_floor: 0,
  max_drawdown_tolerance: null,
  reserve_floor_is_hard_constraint: true,
  one_time_shocks: [],
  one_time_bonuses: [],
  contribution_pause_periods: [],
  temporary_expense_phases: [],
  milestones: [],
  stress_test_mode: "none",
  preset: "balanced",
  seed: 42,
};

export const numberFormatter = new Intl.NumberFormat("en-US");

export const currencyFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});

export const percentFormatter = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export const simulationPresetDefaults: Record<
  SimulationPreset,
  Pick<
    SimulationInputs,
    "annual_return_mean" | "annual_return_volatility" | "annual_inflation_mean" | "annual_inflation_volatility"
  >
> = {
  conservative: {
    annual_return_mean: 0.04,
    annual_return_volatility: 0.07,
    annual_inflation_mean: 0.025,
    annual_inflation_volatility: 0.01,
  },
  balanced: {
    annual_return_mean: 0.065,
    annual_return_volatility: 0.12,
    annual_inflation_mean: 0.025,
    annual_inflation_volatility: 0.01,
  },
  growth: {
    annual_return_mean: 0.08,
    annual_return_volatility: 0.17,
    annual_inflation_mean: 0.025,
    annual_inflation_volatility: 0.012,
  },
  aggressive: {
    annual_return_mean: 0.095,
    annual_return_volatility: 0.23,
    annual_inflation_mean: 0.025,
    annual_inflation_volatility: 0.015,
  },
};

export const simulationPresetLabels: Record<SimulationPreset, string> = {
  conservative: "Conservative",
  balanced: "Balanced",
  growth: "Growth",
  aggressive: "Aggressive",
};

export const simulationPresetDescriptions: Record<SimulationPreset, string> = {
  conservative: "Lower expected return, lower swing risk.",
  balanced: "Moderate growth with more even volatility.",
  growth: "Higher expected return with a bigger spread of outcomes.",
  aggressive: "Maximum growth tilt and the widest range of results.",
};

export function formatCurrency(value: number) {
  return currencyFormatter.format(value);
}

export function formatCompactCurrency(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatPercent(value: number) {
  return percentFormatter.format(value);
}

export function formatInteger(value: number) {
  return numberFormatter.format(value);
}

export function formatSignedCurrency(value: number) {
  const absolute = formatCurrency(Math.abs(value));
  return value < 0 ? `-${absolute}` : absolute;
}

export function parseFormattedNumber(
  value: string,
  options: {
    allowNegative?: boolean;
    allowDecimal?: boolean;
  } = {},
) {
  const { allowNegative = false, allowDecimal = false } = options;
  const stripped = value.replace(/,/g, "").trim();
  if (stripped === "") {
    return null;
  }
  const pattern = allowDecimal
    ? allowNegative
      ? /^-?\d*(\.\d*)?$/
      : /^\d*(\.\d*)?$/
    : allowNegative
      ? /^-?\d+$/
      : /^\d+$/;
  if (!pattern.test(stripped)) {
    return null;
  }
  const parsed = Number(stripped);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatNumberInput(value: number | null | undefined) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return "";
  }
  return formatInteger(value);
}

export function buildSimulationInterpretation(result: SimulationResponse) {
  const targetLabel = result.inputs.inflation_adjust_target ? "inflation-adjusted target" : "target";
  return `You currently have a ${formatPercent(
    result.summary.overall_probability_hit_target,
  )} chance of reaching your ${targetLabel} in ${formatInteger(result.inputs.years)} years.`;
}

export function buildSimulationStatusLabel(probability: number) {
  if (probability >= 0.8) {
    return "On track";
  }
  if (probability >= 0.6) {
    return "Close to target";
  }
  return "Below target";
}

export function buildProbabilityChartData(result: SimulationResponse) {
  return result.yearly_results.map((year) => ({
    label: `Year ${year.year}`,
    year: year.year,
    probability: year.probability_hit_target,
  }));
}

export function buildSummaryMetrics(summary: SimulationSummary) {
  return [
    { key: "downside", label: "Downside", value: summary.final_p10 },
    { key: "conservative", label: "Conservative", value: summary.final_p25 },
    { key: "median", label: "Median", value: summary.final_p50 },
    { key: "optimistic", label: "Optimistic", value: summary.final_p75 },
    { key: "upside", label: "Upside", value: summary.final_p90 },
  ] as const;
}

export function formatContributionGrowth(value: number) {
  return `${(value * 100).toFixed(1)}%`;
}

export function formatYearsAsDate(years: number, baseDate = new Date()) {
  const next = new Date(baseDate);
  next.setFullYear(next.getFullYear() + years);
  return next.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

export function cloneSimulationInputs(inputs: SimulationInputs): SimulationInputs {
  return {
    ...inputs,
    one_time_shocks: inputs.one_time_shocks.map((shock) => ({ ...shock })),
    one_time_bonuses: inputs.one_time_bonuses.map((bonus) => ({ ...bonus })),
    contribution_pause_periods: inputs.contribution_pause_periods.map((period) => ({ ...period })),
    temporary_expense_phases: inputs.temporary_expense_phases.map((phase) => ({ ...phase })),
    milestones: inputs.milestones.map((milestone) => ({ ...milestone })),
  };
}

export function cloneHomeAffordabilityRequest(inputs: HomeAffordabilityRequest): HomeAffordabilityRequest {
  return {
    ...inputs,
    optional_expense_phases: inputs.optional_expense_phases.map((phase) => ({ ...phase })),
  };
}

export function cloneRetirementGuideRequest(inputs: RetirementGuideRequest): RetirementGuideRequest {
  return {
    ...inputs,
    one_time_retirement_goals: inputs.one_time_retirement_goals.map((goal) => ({ ...goal })),
  };
}
