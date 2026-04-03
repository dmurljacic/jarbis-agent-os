from __future__ import annotations

from typing import Annotated, Any, Literal

from pydantic import BaseModel, Field

from simulations.presets import DEFAULT_PRESET_NAME
from simulations.schema import SimulationResponse, YearResult


class PercentileBand(BaseModel):
    p10: float
    p50: float
    p90: float


class ProbabilityPoint(BaseModel):
    period: int = Field(..., ge=1)
    probability: float = Field(..., ge=0.0, le=1.0)


class ComparisonMetricSnapshot(BaseModel):
    scenario_name: str
    scenario_type: str
    metric_value: float
    success_probability: float | None = None
    ending_value: float | None = None
    downside_value: float | None = None
    summary: str


class HouseBuyNowVsWait(BaseModel):
    buy_now_affordable: bool
    wait_one_year_probability: float = Field(..., ge=0.0, le=1.0)
    recommendation: str


class HouseSimulationRequest(BaseModel):
    current_savings: float
    monthly_savings: float
    target_home_price: float = Field(..., gt=0.0)
    years: int = Field(default=10, gt=0)
    down_payment_percent: float = Field(..., gt=0.0, le=1.0)
    mortgage_interest_rate: float = Field(..., ge=0.0)
    property_tax_annual: float = Field(default=0.0, ge=0.0)
    homeowners_insurance_annual: float = Field(default=0.0, ge=0.0)
    closing_cost_estimate: float = Field(default=0.0, ge=0.0)
    monthly_hoa: float = Field(default=0.0, ge=0.0)
    monthly_maintenance_reserve: float = Field(default=0.0, ge=0.0)
    mortgage_term_years: int = Field(default=30, gt=0)
    simulations: int = Field(default=10000, gt=0)
    preset: str = DEFAULT_PRESET_NAME
    annual_return_mean: float | None = None
    annual_return_volatility: float | None = Field(default=None, ge=0.0)
    annual_inflation_mean: float | None = None
    annual_inflation_volatility: float | None = Field(default=None, ge=0.0)
    seed: int | None = None


class HouseSimulationResponse(BaseModel):
    simulation_type: Literal["house"] = "house"
    down_payment_target: float
    probability_affording_down_payment_by_year: list[YearResult]
    estimated_monthly_payment_range: PercentileBand
    safe_affordability_range: PercentileBand
    buy_now_vs_wait_one_year: HouseBuyNowVsWait
    assumptions_used: dict[str, Any]
    warnings: list[str] = Field(default_factory=list)
    core_simulation: SimulationResponse


class HomeAffordabilityExpensePhase(BaseModel):
    start_year: int = Field(..., ge=1)
    end_year: int = Field(..., ge=1)
    monthly_amount: float = Field(..., ge=0.0)
    label: str | None = None


class HomeAffordabilityRequest(BaseModel):
    home_price: float = Field(..., gt=0.0)
    down_payment_amount: float | None = Field(default=None, ge=0.0)
    down_payment_percent: float | None = Field(default=None, ge=0.0, le=1.0)
    mortgage_interest_rate: float = Field(..., ge=0.0)
    loan_term_years: int = Field(default=30, gt=0)
    property_tax_annual: float | None = Field(default=None, ge=0.0)
    homeowners_insurance_annual: float | None = Field(default=None, ge=0.0)
    monthly_hoa: float = Field(default=0.0, ge=0.0)
    monthly_maintenance_reserve: float | None = Field(default=None, ge=0.0)
    closing_costs: float | None = Field(default=None, ge=0.0)
    moving_furnishing_costs: float = Field(default=0.0, ge=0.0)
    immediate_repair_costs: float = Field(default=0.0, ge=0.0)
    household_gross_monthly_income: float = Field(..., ge=0.0)
    existing_monthly_debt_payments: float = Field(default=0.0, ge=0.0)
    current_liquid_savings: float = Field(..., ge=0.0)
    emergency_fund_target_floor: float = Field(default=0.0, ge=0.0)
    expected_income_growth: float = 0.03
    partner_monthly_contribution: float = Field(default=0.0, ge=0.0)
    monthly_non_housing_living_costs: float | None = Field(default=None, ge=0.0)
    optional_expense_phases: list[HomeAffordabilityExpensePhase] = Field(default_factory=list)
    planning_horizon_years: int = Field(default=10, gt=0)
    long_term_goal_amount: float | None = Field(default=None, ge=0.0)
    target_success_probability: float = Field(default=0.75, ge=0.5, le=0.99)
    preset: str = DEFAULT_PRESET_NAME
    annual_return_mean: float | None = None
    annual_return_volatility: float | None = Field(default=None, ge=0.0)
    annual_inflation_mean: float | None = None
    annual_inflation_volatility: float | None = Field(default=None, ge=0.0)
    simulations: int = Field(default=10000, gt=0)
    seed: int | None = None


class HomeAffordabilitySummary(BaseModel):
    verdict: Literal["safe_to_buy_now", "affordable_but_tight", "borderline", "not_safe_yet"]
    headline: str
    detail: str


class HomeAffordabilityMetrics(BaseModel):
    home_price: float
    down_payment_amount: float
    down_payment_percent: float = Field(..., ge=0.0, le=1.0)
    loan_amount: float
    monthly_principal_and_interest: float
    monthly_property_tax: float
    monthly_homeowners_insurance: float
    monthly_hoa: float
    monthly_maintenance_reserve: float
    monthly_total_housing_cost: float
    cash_required_to_close: float
    post_close_cash_remaining: float
    front_end_housing_ratio: float
    back_end_debt_to_income_ratio: float
    reserve_months_remaining: float
    monthly_non_housing_living_costs: float
    monthly_cashflow_after_purchase: float


class HomeAffordabilityStressResult(BaseModel):
    id: Literal["current", "early_recession", "clustered_downturn", "job_loss", "market_and_expense_shock"]
    name: str
    description: str
    probability_preserving_reserve: float = Field(..., ge=0.0, le=1.0)
    probability_staying_solvent: float = Field(..., ge=0.0, le=1.0)
    probability_hitting_long_term_goal: float = Field(..., ge=0.0, le=1.0)
    median_ending_liquid_balance: float
    downside_case_ending_liquid_balance: float
    upside_case_ending_liquid_balance: float


class HomeAffordabilitySimulationMetrics(BaseModel):
    probability_preserving_emergency_reserve: float = Field(..., ge=0.0, le=1.0)
    probability_staying_solvent: float = Field(..., ge=0.0, le=1.0)
    probability_hitting_long_term_goal: float = Field(..., ge=0.0, le=1.0)
    probability_breaching_reserve_floor: float = Field(..., ge=0.0, le=1.0)
    shortfall_probability: float = Field(..., ge=0.0, le=1.0)
    median_shortfall_amount: float = Field(..., ge=0.0)
    downside_case_ending_liquid_balance: float
    median_ending_liquid_balance: float
    upside_case_ending_liquid_balance: float
    weakest_stress_case: str | None = None
    stress_test_results: list[HomeAffordabilityStressResult] = Field(default_factory=list)


class HomeAffordabilityRiskAnalysis(BaseModel):
    biggest_risk: str
    first_likely_failure_point: str
    best_case_interpretation: str
    base_case_interpretation: str
    downside_case_interpretation: str


class HomeAffordabilityRecommendation(BaseModel):
    label: str
    detail: str


class HomeAffordabilityAlternativePlan(BaseModel):
    id: Literal["current", "safest", "balanced", "stretch"]
    label: str
    description: str
    home_price: float
    down_payment_amount: float
    monthly_total_housing_cost: float
    cash_required_to_close: float
    post_close_cash_remaining: float
    probability_preserving_reserve: float = Field(..., ge=0.0, le=1.0)
    probability_hitting_long_term_goal: float = Field(..., ge=0.0, le=1.0)
    verdict: str


class HomeAffordabilityResponse(BaseModel):
    simulation_type: Literal["home_affordability"] = "home_affordability"
    summary: HomeAffordabilitySummary
    affordability_metrics: HomeAffordabilityMetrics
    simulation_metrics: HomeAffordabilitySimulationMetrics
    risk_analysis: HomeAffordabilityRiskAnalysis
    recommendations: list[HomeAffordabilityRecommendation] = Field(default_factory=list)
    alternative_plans: list[HomeAffordabilityAlternativePlan] = Field(default_factory=list)
    assumptions_used: dict[str, Any]
    estimated_inputs: list[str] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    core_simulation: SimulationResponse


class BudgetSimulationRequest(BaseModel):
    monthly_income: float
    fixed_monthly_expenses: float = Field(..., ge=0.0)
    variable_monthly_expenses: dict[str, float] = Field(default_factory=dict)
    ynab_category_history: dict[str, list[float]] = Field(default_factory=dict)
    emergency_spending_shock_amount: float = Field(default=0.0, ge=0.0)
    emergency_spending_shock_probability: float = Field(default=0.1, ge=0.0, le=1.0)
    buffer_cash_reserve: float = Field(default=0.0, ge=0.0)
    months: int = Field(default=12, gt=0)
    simulations: int = Field(default=10000, gt=0)
    seed: int | None = None


class BudgetMonthlyResult(BaseModel):
    month: int = Field(..., ge=1)
    p10_spend: float
    p50_spend: float
    p90_spend: float
    probability_overspend: float = Field(..., ge=0.0, le=1.0)


class BudgetSimulationResponse(BaseModel):
    simulation_type: Literal["budget"] = "budget"
    probability_overspending_by_month: list[ProbabilityPoint]
    monthly_results: list[BudgetMonthlyResult]
    recommended_cash_buffer: float
    high_risk_categories: list[str]
    expected_average_monthly_spend: float
    downside_monthly_spend: float
    assumptions_used: dict[str, Any]
    warnings: list[str] = Field(default_factory=list)


class RunwaySimulationRequest(BaseModel):
    cash_savings: float
    monthly_expenses: float = Field(..., ge=0.0)
    reduced_monthly_expenses: float = Field(..., ge=0.0)
    severance_total: float = Field(default=0.0, ge=0.0)
    unemployment_monthly_income: float = Field(default=0.0, ge=0.0)
    side_income_monthly: float = Field(default=0.0, ge=0.0)
    monthly_income_before_disruption: float = 0.0
    income_disruption_probability: float = Field(default=1.0, ge=0.0, le=1.0)
    income_disruption_fraction_mean: float = Field(default=1.0, ge=0.0, le=1.0)
    income_disruption_fraction_volatility: float = Field(default=0.0, ge=0.0)
    months: int = Field(default=24, gt=0)
    simulations: int = Field(default=10000, gt=0)
    seed: int | None = None


class RunwayBalanceResult(BaseModel):
    month: int = Field(..., ge=1)
    p10_balance: float
    p50_balance: float
    p90_balance: float


class RunwayProbabilityResult(BaseModel):
    months: int = Field(..., ge=1)
    probability: float = Field(..., ge=0.0, le=1.0)


class RunwaySimulationResponse(BaseModel):
    simulation_type: Literal["runway"] = "runway"
    runway_months: PercentileBand
    probability_lasting_months: list[RunwayProbabilityResult]
    emergency_fund_recommendation: float
    balance_results: list[RunwayBalanceResult]
    assumptions_used: dict[str, Any]
    warnings: list[str] = Field(default_factory=list)


class RetirementSimulationRequest(BaseModel):
    current_retirement_balance: float
    annual_contributions: float
    retirement_age: int = Field(..., gt=0)
    current_age: int = Field(..., ge=0)
    life_expectancy_age: int = Field(default=90, gt=0)
    annual_spending_in_retirement: float = Field(..., ge=0.0)
    withdrawal_rate: float = Field(default=0.04, ge=0.0)
    simulations: int = Field(default=10000, gt=0)
    preset: str = DEFAULT_PRESET_NAME
    annual_return_mean: float | None = None
    annual_return_volatility: float | None = Field(default=None, ge=0.0)
    annual_inflation_mean: float | None = None
    annual_inflation_volatility: float | None = Field(default=None, ge=0.0)
    seed: int | None = None


class RetirementBalanceResult(BaseModel):
    age: int = Field(..., ge=0)
    p10_balance: float
    p50_balance: float
    p90_balance: float


class RetirementSimulationResponse(BaseModel):
    simulation_type: Literal["retirement"] = "retirement"
    probability_of_success_through_life_expectancy: float = Field(..., ge=0.0, le=1.0)
    money_runs_out_age_range: PercentileBand | None = None
    projected_balance_over_time: list[RetirementBalanceResult]
    safe_retirement_age_range: PercentileBand
    assumptions_used: dict[str, Any]
    warnings: list[str] = Field(default_factory=list)


class RetirementOneTimeGoal(BaseModel):
    target_age: int = Field(..., ge=0)
    amount: float = Field(..., ge=0.0)
    label: str | None = None


class RetirementGuideRequest(BaseModel):
    current_age: int = Field(..., ge=0)
    target_retirement_age: int = Field(..., gt=0)
    current_retirement_savings: float = Field(..., ge=0.0)
    monthly_retirement_contribution: float = Field(..., ge=0.0)
    annual_income: float = Field(..., ge=0.0)
    desired_retirement_spending_monthly: float = Field(..., ge=0.0)
    employer_match_rate: float = Field(default=0.0, ge=0.0, le=1.0)
    salary_growth: float = 0.03
    contribution_growth: float = 0.02
    inflation: float | None = Field(default=None, ge=0.0)
    expected_return: float | None = None
    volatility: float | None = Field(default=None, ge=0.0)
    social_security_monthly_estimate: float = Field(default=0.0, ge=0.0)
    pension_monthly_income: float = Field(default=0.0, ge=0.0)
    taxable_account_balance: float = Field(default=0.0, ge=0.0)
    monthly_healthcare_cost_estimate: float = Field(default=0.0, ge=0.0)
    one_time_retirement_goals: list[RetirementOneTimeGoal] = Field(default_factory=list)
    part_time_retirement_income_monthly: float = Field(default=0.0, ge=0.0)
    emergency_reserve_target: float = Field(default=0.0, ge=0.0)
    life_expectancy_age: int = Field(default=90, gt=0)
    withdrawal_rate: float = Field(default=0.04, ge=0.0, le=0.12)
    target_success_probability: float = Field(default=0.8, ge=0.5, le=0.99)
    preset: str = DEFAULT_PRESET_NAME
    simulations: int = Field(default=10000, gt=0)
    seed: int | None = None


class RetirementGuideSummary(BaseModel):
    verdict: Literal["on_track", "borderline", "behind_target", "early_retirement_tight"]
    headline: str
    detail: str


class RetirementReadinessMetrics(BaseModel):
    projected_savings_at_retirement: float
    inflation_adjusted_retirement_target: float
    estimated_monthly_retirement_income: float
    estimated_monthly_withdrawal_amount: float
    years_portfolio_is_projected_to_last: float
    probability_of_retirement_success: float = Field(..., ge=0.0, le=1.0)
    downside_retirement_outcome: float
    best_retirement_age_under_current_plan: float
    monthly_savings_change_needed: float
    target_retirement_age: int


class RetirementGuideStressResult(BaseModel):
    id: Literal["current", "early_recession", "clustered_downturn", "job_loss", "market_and_expense_shock"]
    name: str
    description: str
    probability_of_success: float = Field(..., ge=0.0, le=1.0)
    retirement_balance_p50: float
    ending_balance_p10: float
    ending_balance_p50: float
    ending_balance_p90: float


class RetirementGuideSimulationMetrics(BaseModel):
    probability_of_retirement_success: float = Field(..., ge=0.0, le=1.0)
    downside_retirement_balance: float
    median_retirement_balance: float
    upside_retirement_balance: float
    downside_ending_balance: float
    median_ending_balance: float
    upside_ending_balance: float
    weakest_stress_case: str | None = None
    stress_test_results: list[RetirementGuideStressResult] = Field(default_factory=list)


class RetirementGuideRiskAnalysis(BaseModel):
    biggest_risk: str
    safest_version_of_plan: str
    best_case_interpretation: str
    base_case_interpretation: str
    downside_case_interpretation: str


class RetirementGuideRecommendation(BaseModel):
    label: str
    detail: str


class RetirementGuideAlternativePlan(BaseModel):
    id: Literal["current", "safest", "balanced", "stretch"]
    label: str
    description: str
    retirement_age: int
    monthly_contribution: float
    desired_spending_monthly: float
    probability_of_success: float = Field(..., ge=0.0, le=1.0)
    projected_savings_at_retirement: float
    verdict: str


class RetirementGuideResponse(BaseModel):
    simulation_type: Literal["retirement_guide"] = "retirement_guide"
    summary: RetirementGuideSummary
    readiness_metrics: RetirementReadinessMetrics
    simulation_metrics: RetirementGuideSimulationMetrics
    risk_analysis: RetirementGuideRiskAnalysis
    recommendations: list[RetirementGuideRecommendation] = Field(default_factory=list)
    alternative_plans: list[RetirementGuideAlternativePlan] = Field(default_factory=list)
    assumptions_used: dict[str, Any]
    warnings: list[str] = Field(default_factory=list)


class ProjectAlternativeScenario(BaseModel):
    label: str
    estimated_project_cost: float = Field(..., gt=0.0)
    cost_overrun_mean: float = 0.15
    cost_overrun_volatility: float = Field(default=0.1, ge=0.0)
    timeline_delay_months_mean: float = Field(default=0.0, ge=0.0)
    timeline_delay_months_volatility: float = Field(default=0.0, ge=0.0)
    financing_rate: float | None = Field(default=None, ge=0.0)
    financing_term_months: int | None = Field(default=None, gt=0)
    maintenance_follow_on_cost: float = Field(default=0.0, ge=0.0)


class ProjectSimulationRequest(BaseModel):
    estimated_project_cost: float = Field(..., gt=0.0)
    budget_limit: float | None = Field(default=None, gt=0.0)
    cost_overrun_mean: float = 0.15
    cost_overrun_volatility: float = Field(default=0.1, ge=0.0)
    timeline_delay_months_mean: float = Field(default=0.0, ge=0.0)
    timeline_delay_months_volatility: float = Field(default=0.0, ge=0.0)
    financing_rate: float | None = Field(default=None, ge=0.0)
    financing_term_months: int | None = Field(default=None, gt=0)
    maintenance_follow_on_cost: float = Field(default=0.0, ge=0.0)
    simulations: int = Field(default=10000, gt=0)
    seed: int | None = None
    alternative_scenario: ProjectAlternativeScenario | None = None


class ProjectAlternativeComparison(BaseModel):
    primary_label: str
    alternative_label: str
    lower_cost_option: str
    primary_median_cost: float
    alternative_median_cost: float


class ProjectSimulationResponse(BaseModel):
    simulation_type: Literal["project"] = "project"
    total_cost_range: PercentileBand
    timeline_delay_months_range: PercentileBand
    probability_staying_under_budget: float = Field(..., ge=0.0, le=1.0)
    diy_vs_contractor_comparison: ProjectAlternativeComparison | None = None
    assumptions_used: dict[str, Any]
    warnings: list[str] = Field(default_factory=list)


class HouseDecisionScenario(BaseModel):
    scenario_type: Literal["house"]
    scenario_name: str
    request: HouseSimulationRequest


class RetirementDecisionScenario(BaseModel):
    scenario_type: Literal["retirement"]
    scenario_name: str
    request: RetirementSimulationRequest


class BudgetDecisionScenario(BaseModel):
    scenario_type: Literal["budget"]
    scenario_name: str
    request: BudgetSimulationRequest


class RunwayDecisionScenario(BaseModel):
    scenario_type: Literal["runway"]
    scenario_name: str
    request: RunwaySimulationRequest


class ProjectDecisionScenario(BaseModel):
    scenario_type: Literal["project"]
    scenario_name: str
    request: ProjectSimulationRequest


DecisionScenarioDefinition = Annotated[
    HouseDecisionScenario
    | RetirementDecisionScenario
    | BudgetDecisionScenario
    | RunwayDecisionScenario
    | ProjectDecisionScenario,
    Field(discriminator="scenario_type"),
]


class DecisionSimulationRequest(BaseModel):
    scenarios: list[DecisionScenarioDefinition] = Field(..., min_length=2)
    comparison_horizon: int = Field(default=1, gt=0)
    ranking_metric: Literal["success_probability", "ending_cash", "downside_protection"] = "success_probability"
    seed: int | None = None


class DecisionSimulationResponse(BaseModel):
    simulation_type: Literal["decision"] = "decision"
    comparisons: list[ComparisonMetricSnapshot]
    winning_scenario: str
    tradeoff_summary: str
    assumptions_used: dict[str, Any]
    warnings: list[str] = Field(default_factory=list)
