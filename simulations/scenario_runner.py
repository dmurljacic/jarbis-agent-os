from __future__ import annotations

from typing import Any

import numpy as np
from numpy.random import default_rng

from simulations.formatter import format_simulation_response
from simulations.monte_carlo import (
    annual_rate_to_period_rate,
    apply_preset,
    evolve_balance_paths,
    percentile_triplet,
    run_simulation,
    sample_return_paths,
)
from simulations.presets import get_preset_config
from simulations.scenario_formatter import (
    format_budget_simulation,
    format_decision_simulation,
    format_house_simulation,
    format_project_simulation,
    format_retirement_simulation,
    format_runway_simulation,
)
from simulations.scenario_schema import (
    BudgetMonthlyResult,
    BudgetSimulationRequest,
    BudgetSimulationResponse,
    ComparisonMetricSnapshot,
    DecisionSimulationRequest,
    DecisionSimulationResponse,
    HomeAffordabilityAlternativePlan,
    HomeAffordabilityMetrics,
    HomeAffordabilityRecommendation,
    HomeAffordabilityRequest,
    HomeAffordabilityResponse,
    HomeAffordabilityRiskAnalysis,
    HomeAffordabilitySimulationMetrics,
    HomeAffordabilityStressResult,
    HomeAffordabilitySummary,
    HouseBuyNowVsWait,
    HouseSimulationRequest,
    HouseSimulationResponse,
    PercentileBand,
    ProbabilityPoint,
    ProjectAlternativeComparison,
    ProjectSimulationRequest,
    ProjectSimulationResponse,
    RetirementBalanceResult,
    RetirementGuideAlternativePlan,
    RetirementGuideRecommendation,
    RetirementGuideRequest,
    RetirementGuideResponse,
    RetirementGuideRiskAnalysis,
    RetirementGuideSimulationMetrics,
    RetirementGuideStressResult,
    RetirementGuideSummary,
    RetirementReadinessMetrics,
    RetirementSimulationRequest,
    RetirementSimulationResponse,
    RunwayBalanceResult,
    RunwayProbabilityResult,
    RunwaySimulationRequest,
    RunwaySimulationResponse,
)
from simulations.schema import SimulationInputs


def _resolved_market_assumptions(
    preset_name: str,
    annual_return_mean: float | None,
    annual_return_volatility: float | None,
    annual_inflation_mean: float | None,
    annual_inflation_volatility: float | None,
) -> dict[str, float | str]:
    preset = get_preset_config(preset_name)
    return {
        "preset": preset_name,
        "annual_return_mean": preset.annual_return_mean if annual_return_mean is None else annual_return_mean,
        "annual_return_volatility": preset.annual_return_volatility
        if annual_return_volatility is None
        else annual_return_volatility,
        "annual_inflation_mean": preset.annual_inflation_mean if annual_inflation_mean is None else annual_inflation_mean,
        "annual_inflation_volatility": preset.annual_inflation_volatility
        if annual_inflation_volatility is None
        else annual_inflation_volatility,
    }


def _band(values: np.ndarray) -> PercentileBand:
    p10, p50, p90 = percentile_triplet(values)
    return PercentileBand(p10=p10, p50=p50, p90=p90)


def _payment_for_loan(principal: float, annual_rate: float, months: int) -> float:
    if months <= 0:
        raise ValueError("mortgage_term_years must be positive.")
    if annual_rate == 0:
        return principal / months
    monthly_rate = annual_rate / 12.0
    factor = (1.0 + monthly_rate) ** months
    return principal * monthly_rate * factor / (factor - 1.0)


def _loan_from_payment(payment: float, annual_rate: float, months: int) -> float:
    if payment <= 0:
        return 0.0
    if annual_rate == 0:
        return payment * months
    monthly_rate = annual_rate / 12.0
    factor = (1.0 + monthly_rate) ** months
    return payment * (factor - 1.0) / (monthly_rate * factor)


def _house_monthly_payment(home_price: float, request: HouseSimulationRequest) -> float:
    principal = max(0.0, home_price * (1.0 - request.down_payment_percent))
    monthly_p_and_i = _payment_for_loan(principal, request.mortgage_interest_rate, request.mortgage_term_years * 12)
    other_monthly = (
        request.property_tax_annual / 12.0
        + request.homeowners_insurance_annual / 12.0
        + request.monthly_hoa
        + request.monthly_maintenance_reserve
    )
    return monthly_p_and_i + other_monthly


def _house_affordability_range(request: HouseSimulationRequest) -> PercentileBand:
    fixed_monthly = (
        request.property_tax_annual / 12.0
        + request.homeowners_insurance_annual / 12.0
        + request.monthly_hoa
        + request.monthly_maintenance_reserve
    )
    budgets = np.array([0.8, 1.0, 1.2], dtype=float) * max(0.0, request.monthly_savings)
    principal_budgets = np.maximum(budgets - fixed_monthly, 0.0)
    loans = np.array(
        [_loan_from_payment(payment, request.mortgage_interest_rate, request.mortgage_term_years * 12) for payment in principal_budgets]
    )
    prices = loans / max(1e-9, 1.0 - request.down_payment_percent)
    return PercentileBand(p10=float(prices[0]), p50=float(prices[1]), p90=float(prices[2]))


def _resolved_down_payment(home_price: float, down_payment_amount: float | None, down_payment_percent: float | None) -> tuple[float, float]:
    if down_payment_amount is not None:
        amount = max(0.0, down_payment_amount)
        percent = amount / home_price if home_price > 0 else 0.0
        return amount, percent

    percent = 0.2 if down_payment_percent is None else down_payment_percent
    amount = home_price * percent
    return amount, percent


def _default_non_housing_cost(monthly_income: float) -> float:
    return max(2500.0, monthly_income * 0.22)


def _estimate_home_cost_inputs(request: HomeAffordabilityRequest) -> tuple[dict[str, float], list[str]]:
    estimated_inputs: list[str] = []
    property_tax_annual = request.property_tax_annual
    if property_tax_annual is None:
        property_tax_annual = request.home_price * 0.011
        estimated_inputs.append("Property tax estimate")

    homeowners_insurance_annual = request.homeowners_insurance_annual
    if homeowners_insurance_annual is None:
        homeowners_insurance_annual = request.home_price * 0.0035
        estimated_inputs.append("Homeowners insurance estimate")

    monthly_maintenance_reserve = request.monthly_maintenance_reserve
    if monthly_maintenance_reserve is None:
        monthly_maintenance_reserve = (request.home_price * 0.01) / 12.0
        estimated_inputs.append("Maintenance reserve estimate")

    closing_costs = request.closing_costs
    if closing_costs is None:
        closing_costs = request.home_price * 0.03
        estimated_inputs.append("Closing cost estimate")

    monthly_non_housing_living_costs = request.monthly_non_housing_living_costs
    if monthly_non_housing_living_costs is None:
        monthly_non_housing_living_costs = _default_non_housing_cost(
            request.household_gross_monthly_income + request.partner_monthly_contribution
        )
        estimated_inputs.append("Non-housing living cost estimate")

    return (
        {
            "property_tax_annual": property_tax_annual,
            "homeowners_insurance_annual": homeowners_insurance_annual,
            "monthly_maintenance_reserve": monthly_maintenance_reserve,
            "closing_costs": closing_costs,
            "monthly_non_housing_living_costs": monthly_non_housing_living_costs,
        },
        estimated_inputs,
    )


def _stress_result_name(mode: str) -> tuple[str, str]:
    mapping = {
        "current": ("Current plan", "Current purchase assumptions without additional stress."),
        "early_recession": ("Early recession", "A downturn hits before the plan has time to rebuild cash."),
        "clustered_downturn": ("Clustered downturn", "Several weak market years arrive together."),
        "job_loss": ("Job loss / income hit", "Income gets squeezed early and savings recovery slows."),
        "market_and_expense_shock": ("Market drop + expense spike", "A market setback lands with a near-term spending shock."),
    }
    return mapping[mode]


def _build_home_verdict(
    reserve_probability: float,
    solvent_probability: float,
    goal_probability: float,
    front_end_ratio: float,
    back_end_ratio: float,
    post_close_cash: float,
    emergency_floor: float,
) -> tuple[str, str, str]:
    if post_close_cash < 0 or solvent_probability < 0.7 or reserve_probability < 0.5:
        return (
            "not_safe_yet",
            "Not safe yet",
            "The purchase leaves too little cushion or too much downside risk under the current assumptions.",
        )
    if reserve_probability >= 0.8 and solvent_probability >= 0.9 and goal_probability >= 0.7 and front_end_ratio <= 0.31 and back_end_ratio <= 0.43 and post_close_cash >= emergency_floor:
        return (
            "safe_to_buy_now",
            "Safe to buy now",
            "The purchase appears supportable while still preserving a meaningful reserve under most modeled paths.",
        )
    if reserve_probability >= 0.65 and solvent_probability >= 0.85 and back_end_ratio <= 0.48:
        return (
            "affordable_but_tight",
            "Affordable but tight",
            "The purchase can work, but the reserve cushion is not especially forgiving if an early setback arrives.",
        )
    return (
        "borderline",
        "Borderline",
        "The purchase is close enough to work in normal conditions, but it still looks vulnerable under weaker sequences.",
    )


def _build_affordability_metrics(
    request: HomeAffordabilityRequest,
    home_cost_inputs: dict[str, float],
) -> HomeAffordabilityMetrics:
    down_payment_amount, down_payment_percent = _resolved_down_payment(
        request.home_price,
        request.down_payment_amount,
        request.down_payment_percent,
    )
    loan_amount = max(0.0, request.home_price - down_payment_amount)
    monthly_principal_and_interest = _payment_for_loan(
        loan_amount,
        request.mortgage_interest_rate,
        request.loan_term_years * 12,
    )
    monthly_property_tax = home_cost_inputs["property_tax_annual"] / 12.0
    monthly_homeowners_insurance = home_cost_inputs["homeowners_insurance_annual"] / 12.0
    monthly_total_housing_cost = (
        monthly_principal_and_interest
        + monthly_property_tax
        + monthly_homeowners_insurance
        + request.monthly_hoa
        + home_cost_inputs["monthly_maintenance_reserve"]
    )
    cash_required_to_close = (
        down_payment_amount
        + home_cost_inputs["closing_costs"]
        + request.moving_furnishing_costs
        + request.immediate_repair_costs
    )
    post_close_cash_remaining = request.current_liquid_savings - cash_required_to_close
    effective_income = request.household_gross_monthly_income + request.partner_monthly_contribution
    front_end_housing_ratio = monthly_total_housing_cost / max(effective_income, 1.0)
    back_end_debt_to_income_ratio = (monthly_total_housing_cost + request.existing_monthly_debt_payments) / max(effective_income, 1.0)
    reserve_months_remaining = post_close_cash_remaining / max(
        monthly_total_housing_cost + request.existing_monthly_debt_payments + home_cost_inputs["monthly_non_housing_living_costs"],
        1.0,
    )
    monthly_cashflow_after_purchase = (
        effective_income
        - monthly_total_housing_cost
        - request.existing_monthly_debt_payments
        - home_cost_inputs["monthly_non_housing_living_costs"]
    )

    return HomeAffordabilityMetrics(
        home_price=request.home_price,
        down_payment_amount=down_payment_amount,
        down_payment_percent=down_payment_percent,
        loan_amount=loan_amount,
        monthly_principal_and_interest=monthly_principal_and_interest,
        monthly_property_tax=monthly_property_tax,
        monthly_homeowners_insurance=monthly_homeowners_insurance,
        monthly_hoa=request.monthly_hoa,
        monthly_maintenance_reserve=home_cost_inputs["monthly_maintenance_reserve"],
        monthly_total_housing_cost=monthly_total_housing_cost,
        cash_required_to_close=cash_required_to_close,
        post_close_cash_remaining=post_close_cash_remaining,
        front_end_housing_ratio=front_end_housing_ratio,
        back_end_debt_to_income_ratio=back_end_debt_to_income_ratio,
        reserve_months_remaining=reserve_months_remaining,
        monthly_non_housing_living_costs=home_cost_inputs["monthly_non_housing_living_costs"],
        monthly_cashflow_after_purchase=monthly_cashflow_after_purchase,
    )


def _build_home_simulation_inputs(
    request: HomeAffordabilityRequest,
    metrics: HomeAffordabilityMetrics,
    stress_test_mode: str,
) -> SimulationInputs:
    temporary_expense_phases = [
        {
            "start_year": phase.start_year,
            "end_year": phase.end_year,
            "annual_amount": phase.monthly_amount * 12.0,
            "label": phase.label,
        }
        for phase in request.optional_expense_phases
    ]
    long_term_goal_amount = request.long_term_goal_amount
    if long_term_goal_amount is None:
        long_term_goal_amount = max(
            request.current_liquid_savings,
            request.emergency_fund_target_floor + max(metrics.monthly_total_housing_cost * 12.0, 25_000.0),
        )

    return SimulationInputs(
        current_savings=max(0.0, metrics.post_close_cash_remaining),
        monthly_contribution=0.0,
        annual_salary_growth=request.expected_income_growth,
        annual_income=(request.household_gross_monthly_income + request.partner_monthly_contribution) * 12.0,
        annual_expenses=(
            metrics.monthly_total_housing_cost
            + request.existing_monthly_debt_payments
            + metrics.monthly_non_housing_living_costs
        )
        * 12.0,
        recurring_extra_expenses=0.0,
        target_amount=long_term_goal_amount,
        years=request.planning_horizon_years,
        simulations=request.simulations,
        preset=request.preset,
        annual_return_mean=float(_resolved_market_assumptions(
            request.preset,
            request.annual_return_mean,
            request.annual_return_volatility,
            request.annual_inflation_mean,
            request.annual_inflation_volatility,
        )["annual_return_mean"]),
        annual_return_volatility=float(_resolved_market_assumptions(
            request.preset,
            request.annual_return_mean,
            request.annual_return_volatility,
            request.annual_inflation_mean,
            request.annual_inflation_volatility,
        )["annual_return_volatility"]),
        annual_inflation_mean=float(_resolved_market_assumptions(
            request.preset,
            request.annual_return_mean,
            request.annual_return_volatility,
            request.annual_inflation_mean,
            request.annual_inflation_volatility,
        )["annual_inflation_mean"]),
        annual_inflation_volatility=float(_resolved_market_assumptions(
            request.preset,
            request.annual_return_mean,
            request.annual_return_volatility,
            request.annual_inflation_mean,
            request.annual_inflation_volatility,
        )["annual_inflation_volatility"]),
        inflation_adjust_target=True,
        minimum_reserve_floor=request.emergency_fund_target_floor,
        reserve_floor_is_hard_constraint=False,
        temporary_expense_phases=temporary_expense_phases,
        milestones=[
            {
                "name": "Emergency reserve",
                "target_amount": request.emergency_fund_target_floor,
                "target_year": 1,
            },
            {
                "name": "Rebuild liquid cushion",
                "target_amount": long_term_goal_amount,
                "target_year": request.planning_horizon_years,
            },
        ],
        stress_test_mode=stress_test_mode,
        seed=request.seed,
    )


def _run_home_affordability_core(
    request: HomeAffordabilityRequest,
    stress_test_mode: str = "none",
) -> tuple[SimulationInputs, HomeAffordabilityMetrics, SimulationResponse, list[str], dict[str, float]]:
    home_cost_inputs, estimated_inputs = _estimate_home_cost_inputs(request)
    metrics = _build_affordability_metrics(request, home_cost_inputs)
    simulation_inputs = _build_home_simulation_inputs(request, metrics, stress_test_mode)
    core_response = run_simulation(simulation_inputs)
    return simulation_inputs, metrics, core_response, estimated_inputs, home_cost_inputs


def _build_home_risk_analysis(
    metrics: HomeAffordabilityMetrics,
    core_response: SimulationResponse,
    weakest_stress_case: str | None,
) -> HomeAffordabilityRiskAnalysis:
    if metrics.post_close_cash_remaining < core_response.inputs.minimum_reserve_floor:
        biggest_risk = "The purchase starts below the target emergency reserve, so the plan has almost no early margin for error."
        first_failure = "Emergency reserve at close"
    elif weakest_stress_case:
        biggest_risk = f"The biggest risk is an early setback under the {weakest_stress_case.lower()} scenario."
        first_failure = core_response.summary.first_failing_milestone_name or "Emergency reserve"
    elif core_response.summary.probability_breaching_reserve_floor > 0.2:
        biggest_risk = "The main risk is breaching the reserve floor after closing."
        first_failure = "Reserve floor"
    else:
        biggest_risk = "The main risk is a longer-term shortfall if returns and cash flow both disappoint."
        first_failure = core_response.summary.first_failing_milestone_name or "Long-term goal"

    return HomeAffordabilityRiskAnalysis(
        biggest_risk=biggest_risk,
        first_likely_failure_point=first_failure,
        best_case_interpretation=f"In stronger paths, liquid savings still build toward about ${core_response.summary.final_p90:,.0f} by the horizon.",
        base_case_interpretation=f"The middle path ends near ${core_response.summary.final_p50:,.0f} of liquid savings after buying the home.",
        downside_case_interpretation=f"In weaker paths, liquid savings can fall toward ${core_response.summary.final_p10:,.0f}, which is why reserve protection matters so much.",
    )


def evaluate_home_purchase(request: HomeAffordabilityRequest) -> HomeAffordabilityResponse:
    simulation_inputs, metrics, core_response, estimated_inputs, home_cost_inputs = _run_home_affordability_core(request)

    stress_modes = [
        ("current", "none"),
        ("early_recession", "early_recession"),
        ("clustered_downturn", "clustered_downturn"),
        ("job_loss", "job_loss"),
        ("market_and_expense_shock", "market_and_expense_shock"),
    ]
    stress_test_results: list[HomeAffordabilityStressResult] = []
    weakest_stress_case: str | None = None
    weakest_stress_probability: float | None = None
    for result_id, mode in stress_modes:
        _, _, stress_response, _, _ = _run_home_affordability_core(request, stress_test_mode=mode)
        name, description = _stress_result_name(result_id)
        probability_preserving_reserve = 1.0 - stress_response.summary.probability_breaching_reserve_floor
        probability_staying_solvent = stress_response.summary.probability_ending_above_zero
        probability_hitting_goal = stress_response.summary.overall_probability_hit_target
        stress_test_results.append(
            HomeAffordabilityStressResult(
                id=result_id,  # type: ignore[arg-type]
                name=name,
                description=description,
                probability_preserving_reserve=probability_preserving_reserve,
                probability_staying_solvent=probability_staying_solvent,
                probability_hitting_long_term_goal=probability_hitting_goal,
                median_ending_liquid_balance=stress_response.summary.final_p50,
                downside_case_ending_liquid_balance=stress_response.summary.final_p10,
                upside_case_ending_liquid_balance=stress_response.summary.final_p90,
            )
        )
        if result_id != "current" and (weakest_stress_probability is None or probability_hitting_goal < weakest_stress_probability):
            weakest_stress_probability = probability_hitting_goal
            weakest_stress_case = name

    probability_preserving_reserve = 1.0 - core_response.summary.probability_breaching_reserve_floor
    probability_staying_solvent = core_response.summary.probability_ending_above_zero
    probability_hitting_goal = core_response.summary.overall_probability_hit_target
    verdict, headline, verdict_detail = _build_home_verdict(
        probability_preserving_reserve,
        probability_staying_solvent,
        probability_hitting_goal,
        metrics.front_end_housing_ratio,
        metrics.back_end_debt_to_income_ratio,
        metrics.post_close_cash_remaining,
        request.emergency_fund_target_floor,
    )

    reserve_gap = max(0.0, request.emergency_fund_target_floor - metrics.post_close_cash_remaining)
    estimated_monthly_capacity = max(metrics.monthly_cashflow_after_purchase, 0.0)
    months_to_restore = int(np.ceil(reserve_gap / estimated_monthly_capacity)) if reserve_gap > 0 and estimated_monthly_capacity > 0 else None
    price_reduction_to_43_dti = max(
        0.0,
        (metrics.back_end_debt_to_income_ratio - 0.43) * (request.household_gross_monthly_income + request.partner_monthly_contribution) * 12.0,
    )
    best_lever = (
        "Reduce the purchase price."
        if metrics.back_end_debt_to_income_ratio > 0.43
        else "Keep more cash in reserve after closing."
        if metrics.post_close_cash_remaining < request.emergency_fund_target_floor
        else "Wait and build more cushion first."
        if probability_preserving_reserve < request.target_success_probability
        else "The current structure already looks workable."
    )

    recommendations = [
        HomeAffordabilityRecommendation(
            label="Keep more reserve after closing",
            detail=f"Try to keep about ${max(request.emergency_fund_target_floor, metrics.monthly_total_housing_cost * 6):,.0f} liquid after close. The current plan leaves ${metrics.post_close_cash_remaining:,.0f}.",
        ),
        HomeAffordabilityRecommendation(
            label="Reduce the purchase price",
            detail=f"Cutting the target by about ${max(price_reduction_to_43_dti, request.home_price * 0.05):,.0f} would ease the monthly payment and debt ratio meaningfully.",
        ),
        HomeAffordabilityRecommendation(
            label="Wait and save more",
            detail=(
                f"Waiting about {months_to_restore} months would likely restore the reserve gap if the current monthly surplus holds."
                if months_to_restore is not None
                else "Waiting to build a larger down payment or reserve cushion would make the plan less brittle."
            ),
        ),
        HomeAffordabilityRecommendation(
            label="Lower monthly debt",
            detail=f"Freeing up even ${min(300.0, request.existing_monthly_debt_payments):,.0f} per month of debt service would directly improve both DTI and reserve resiliency.",
        ),
    ]

    alternative_requests = [
        (
            "current",
            "Current plan",
            "The exact purchase assumptions you entered.",
            request,
        ),
        (
            "safest",
            "Safest version",
            "Lower the price and preserve more cash.",
            request.model_copy(
                update={
                    "home_price": request.home_price * 0.9,
                    "down_payment_amount": None,
                    "down_payment_percent": max(request.down_payment_percent or (metrics.down_payment_percent), 0.2),
                }
            ),
        ),
        (
            "balanced",
            "Balanced version",
            "Wait a bit longer, then buy with more reserve preserved.",
            request.model_copy(
                update={
                    "current_liquid_savings": request.current_liquid_savings + max(metrics.monthly_cashflow_after_purchase, 0.0) * 12.0,
                }
            ),
        ),
        (
            "stretch",
            "Stretch version",
            "A slightly more ambitious version that shows how fast affordability can get tight.",
            request.model_copy(
                update={
                    "home_price": request.home_price * 1.05,
                    "down_payment_percent": max(0.15, metrics.down_payment_percent - 0.05),
                    "down_payment_amount": None,
                }
            ),
        ),
    ]
    alternative_plans: list[HomeAffordabilityAlternativePlan] = []
    for alternative_id, label, description, alternative_request in alternative_requests:
        _, alt_metrics, alt_response, _, _ = _run_home_affordability_core(alternative_request)
        alt_probability_reserve = 1.0 - alt_response.summary.probability_breaching_reserve_floor
        alt_probability_goal = alt_response.summary.overall_probability_hit_target
        alt_verdict, alt_headline, _ = _build_home_verdict(
            alt_probability_reserve,
            alt_response.summary.probability_ending_above_zero,
            alt_probability_goal,
            alt_metrics.front_end_housing_ratio,
            alt_metrics.back_end_debt_to_income_ratio,
            alt_metrics.post_close_cash_remaining,
            alternative_request.emergency_fund_target_floor,
        )
        alternative_plans.append(
            HomeAffordabilityAlternativePlan(
                id=alternative_id,  # type: ignore[arg-type]
                label=label,
                description=description,
                home_price=alt_metrics.home_price,
                down_payment_amount=alt_metrics.down_payment_amount,
                monthly_total_housing_cost=alt_metrics.monthly_total_housing_cost,
                cash_required_to_close=alt_metrics.cash_required_to_close,
                post_close_cash_remaining=alt_metrics.post_close_cash_remaining,
                probability_preserving_reserve=alt_probability_reserve,
                probability_hitting_long_term_goal=alt_probability_goal,
                verdict=alt_headline,
            )
        )

    risk_analysis = _build_home_risk_analysis(metrics, core_response, weakest_stress_case)
    assumptions_used: dict[str, Any] = {
        **core_response.summary.assumptions_used,
        "home_price": request.home_price,
        "down_payment_amount": metrics.down_payment_amount,
        "down_payment_percent": metrics.down_payment_percent,
        "mortgage_interest_rate": request.mortgage_interest_rate,
        "loan_term_years": request.loan_term_years,
        "property_tax_annual": home_cost_inputs["property_tax_annual"],
        "homeowners_insurance_annual": home_cost_inputs["homeowners_insurance_annual"],
        "monthly_hoa": request.monthly_hoa,
        "monthly_maintenance_reserve": home_cost_inputs["monthly_maintenance_reserve"],
        "closing_costs": home_cost_inputs["closing_costs"],
        "moving_furnishing_costs": request.moving_furnishing_costs,
        "immediate_repair_costs": request.immediate_repair_costs,
        "household_gross_monthly_income": request.household_gross_monthly_income,
        "existing_monthly_debt_payments": request.existing_monthly_debt_payments,
        "partner_monthly_contribution": request.partner_monthly_contribution,
        "monthly_non_housing_living_costs": home_cost_inputs["monthly_non_housing_living_costs"],
        "planning_horizon_years": request.planning_horizon_years,
        "target_success_probability": request.target_success_probability,
    }

    return HomeAffordabilityResponse(
        summary=HomeAffordabilitySummary(
            verdict=verdict,  # type: ignore[arg-type]
            headline=headline,
            detail=(
                f"The estimated all-in housing payment is ${metrics.monthly_total_housing_cost:,.0f}/month, "
                f"cash needed up front is ${metrics.cash_required_to_close:,.0f}, "
                f"and the plan leaves about ${metrics.post_close_cash_remaining:,.0f} liquid after closing. "
                f"{verdict_detail} The biggest lever right now is {best_lever.lower()}"
            ),
        ),
        affordability_metrics=metrics,
        simulation_metrics=HomeAffordabilitySimulationMetrics(
            probability_preserving_emergency_reserve=probability_preserving_reserve,
            probability_staying_solvent=probability_staying_solvent,
            probability_hitting_long_term_goal=probability_hitting_goal,
            probability_breaching_reserve_floor=core_response.summary.probability_breaching_reserve_floor,
            shortfall_probability=core_response.summary.shortfall_probability,
            median_shortfall_amount=core_response.summary.median_shortfall_amount,
            downside_case_ending_liquid_balance=core_response.summary.final_p10,
            median_ending_liquid_balance=core_response.summary.final_p50,
            upside_case_ending_liquid_balance=core_response.summary.final_p90,
            weakest_stress_case=weakest_stress_case,
            stress_test_results=stress_test_results,
        ),
        risk_analysis=risk_analysis,
        recommendations=recommendations,
        alternative_plans=alternative_plans,
        assumptions_used=assumptions_used,
        estimated_inputs=estimated_inputs,
        warnings=core_response.summary.warnings,
        core_simulation=core_response,
    )


def run_house_simulation(request: HouseSimulationRequest) -> HouseSimulationResponse:
    market = _resolved_market_assumptions(
        request.preset,
        request.annual_return_mean,
        request.annual_return_volatility,
        request.annual_inflation_mean,
        request.annual_inflation_volatility,
    )
    down_payment_target = request.target_home_price * request.down_payment_percent + request.closing_cost_estimate
    base_inputs = SimulationInputs(
        current_savings=request.current_savings,
        monthly_contribution=request.monthly_savings,
        target_amount=down_payment_target,
        years=request.years,
        simulations=request.simulations,
        preset=request.preset,
        annual_return_mean=float(market["annual_return_mean"]),
        annual_return_volatility=float(market["annual_return_volatility"]),
        annual_inflation_mean=float(market["annual_inflation_mean"]),
        annual_inflation_volatility=float(market["annual_inflation_volatility"]),
        seed=request.seed,
    )
    core_response = run_simulation(base_inputs)
    affordability_range = _house_affordability_range(request)
    payment_range = PercentileBand(
        p10=_house_monthly_payment(max(0.0, request.target_home_price * 0.9), request),
        p50=_house_monthly_payment(request.target_home_price, request),
        p90=_house_monthly_payment(request.target_home_price * 1.1, request),
    )
    wait_probability = core_response.yearly_results[0].probability_hit_target if core_response.yearly_results else 0.0
    buy_now_affordable = request.current_savings >= down_payment_target
    recommendation = (
        "Buying now is already feasible under the stated down payment target."
        if buy_now_affordable
        else "Waiting one year improves the odds meaningfully."
        if wait_probability >= 0.5
        else "The current savings path suggests keeping flexibility and saving longer."
    )
    assumptions_used: dict[str, Any] = {
        **core_response.summary.assumptions_used,
        "target_home_price": request.target_home_price,
        "down_payment_percent": request.down_payment_percent,
        "mortgage_interest_rate": request.mortgage_interest_rate,
        "property_tax_annual": request.property_tax_annual,
        "homeowners_insurance_annual": request.homeowners_insurance_annual,
        "closing_cost_estimate": request.closing_cost_estimate,
        "monthly_hoa": request.monthly_hoa,
        "monthly_maintenance_reserve": request.monthly_maintenance_reserve,
        "mortgage_term_years": request.mortgage_term_years,
        "safe_affordability_budget_rule": "80% / 100% / 120% of current monthly savings as housing budget.",
    }
    response = HouseSimulationResponse(
        down_payment_target=down_payment_target,
        probability_affording_down_payment_by_year=core_response.yearly_results,
        estimated_monthly_payment_range=payment_range,
        safe_affordability_range=affordability_range,
        buy_now_vs_wait_one_year=HouseBuyNowVsWait(
            buy_now_affordable=buy_now_affordable,
            wait_one_year_probability=wait_probability,
            recommendation=recommendation,
        ),
        assumptions_used=assumptions_used,
        warnings=core_response.summary.warnings,
        core_simulation=core_response,
    )
    return response


def run_budget_simulation(request: BudgetSimulationRequest) -> BudgetSimulationResponse:
    rng = default_rng(request.seed)
    categories = dict(sorted(request.variable_monthly_expenses.items()))
    if not categories:
        categories = {"variable_spend": 0.0}
    warnings: list[str] = []

    total_variable = np.zeros((request.simulations, request.months), dtype=float)
    category_risk_scores: list[tuple[str, float]] = []
    for name, base_amount in categories.items():
        history = request.ynab_category_history.get(name, [])
        if len(history) >= 2:
            mean = float(np.mean(history))
            stdev = float(np.std(history, ddof=1))
            sample_mean = mean if mean > 0 else base_amount
            sample_volatility = stdev if stdev > 0 else max(sample_mean * 0.05, 1.0)
        else:
            sample_mean = base_amount
            sample_volatility = max(base_amount * 0.2, 25.0 if base_amount > 0 else 0.0)
            if history:
                warnings.append(f"Category '{name}' has limited history; fallback volatility was used.")
        sampled = rng.normal(loc=sample_mean, scale=sample_volatility, size=(request.simulations, request.months))
        sampled = np.clip(sampled, 0.0, None)
        total_variable += sampled
        score = sample_volatility / max(sample_mean, 1.0)
        category_risk_scores.append((name, score))

    shocks = np.where(
        rng.random((request.simulations, request.months)) <= request.emergency_spending_shock_probability,
        request.emergency_spending_shock_amount,
        0.0,
    )
    total_spend = request.fixed_monthly_expenses + total_variable + shocks
    net_cashflows = request.monthly_income - total_spend
    zero_returns = np.zeros((request.simulations, request.months), dtype=float)
    balances = evolve_balance_paths(request.buffer_cash_reserve, zero_returns, net_cashflows, floor_at_zero=False)

    overspend_probabilities = np.mean(total_spend > request.monthly_income, axis=0)
    max_shortfalls = np.max(np.maximum(-balances, 0.0), axis=1)
    monthly_results = []
    probability_overspending_by_month = []
    for month_index in range(request.months):
        p10, p50, p90 = percentile_triplet(total_spend[:, month_index])
        probability = float(overspend_probabilities[month_index])
        monthly_results.append(
            BudgetMonthlyResult(
                month=month_index + 1,
                p10_spend=p10,
                p50_spend=p50,
                p90_spend=p90,
                probability_overspend=probability,
            )
        )
        probability_overspending_by_month.append(ProbabilityPoint(period=month_index + 1, probability=probability))

    response = BudgetSimulationResponse(
        probability_overspending_by_month=probability_overspending_by_month,
        monthly_results=monthly_results,
        recommended_cash_buffer=float(np.percentile(max_shortfalls, 90)),
        high_risk_categories=[name for name, _score in sorted(category_risk_scores, key=lambda item: item[1], reverse=True)[:3]],
        expected_average_monthly_spend=float(np.mean(total_spend)),
        downside_monthly_spend=float(np.percentile(total_spend, 90)),
        assumptions_used={
            "monthly_income": request.monthly_income,
            "fixed_monthly_expenses": request.fixed_monthly_expenses,
            "variable_monthly_expenses": categories,
            "months": request.months,
            "simulations": request.simulations,
            "seed": request.seed,
            "emergency_spending_shock_amount": request.emergency_spending_shock_amount,
            "emergency_spending_shock_probability": request.emergency_spending_shock_probability,
            "buffer_cash_reserve": request.buffer_cash_reserve,
            "high_risk_categories_ranked_by": "category spend volatility divided by mean spend",
        },
        warnings=warnings,
    )
    return response


def run_runway_simulation(request: RunwaySimulationRequest) -> RunwaySimulationResponse:
    rng = default_rng(request.seed)
    disruption_occurs = rng.random(request.simulations) <= request.income_disruption_probability
    loss_fraction = rng.normal(
        loc=request.income_disruption_fraction_mean,
        scale=request.income_disruption_fraction_volatility,
        size=request.simulations,
    )
    loss_fraction = np.clip(loss_fraction, 0.0, 1.0)
    post_disruption_income = np.where(
        disruption_occurs,
        request.monthly_income_before_disruption * (1.0 - loss_fraction),
        request.monthly_income_before_disruption,
    )
    effective_income = post_disruption_income + request.unemployment_monthly_income + request.side_income_monthly
    monthly_cashflow = effective_income - request.reduced_monthly_expenses
    cashflows = np.repeat(monthly_cashflow[:, None], request.months, axis=1)
    cashflows[:, 0] += request.severance_total
    zero_returns = np.zeros((request.simulations, request.months), dtype=float)
    balances = evolve_balance_paths(request.cash_savings, zero_returns, cashflows, floor_at_zero=False)
    exhausted = balances < 0.0
    first_failure_index = np.argmax(exhausted, axis=1)
    failure_occurred = np.any(exhausted, axis=1)
    runway_months = np.where(failure_occurred, first_failure_index + 1, request.months)

    probability_lasting_months = [
        RunwayProbabilityResult(months=threshold, probability=float(np.mean(runway_months >= threshold)))
        for threshold in (3, 6, 12)
        if threshold <= request.months
    ]
    balance_results = []
    for month_index in range(request.months):
        p10, p50, p90 = percentile_triplet(balances[:, month_index])
        balance_results.append(
            RunwayBalanceResult(
                month=month_index + 1,
                p10_balance=p10,
                p50_balance=p50,
                p90_balance=p90,
            )
        )

    response = RunwaySimulationResponse(
        runway_months=_band(runway_months.astype(float)),
        probability_lasting_months=probability_lasting_months,
        emergency_fund_recommendation=float(np.percentile(runway_months, 90) * request.reduced_monthly_expenses),
        balance_results=balance_results,
        assumptions_used={
            "cash_savings": request.cash_savings,
            "monthly_expenses": request.monthly_expenses,
            "reduced_monthly_expenses": request.reduced_monthly_expenses,
            "severance_total": request.severance_total,
            "unemployment_monthly_income": request.unemployment_monthly_income,
            "side_income_monthly": request.side_income_monthly,
            "monthly_income_before_disruption": request.monthly_income_before_disruption,
            "income_disruption_probability": request.income_disruption_probability,
            "income_disruption_fraction_mean": request.income_disruption_fraction_mean,
            "income_disruption_fraction_volatility": request.income_disruption_fraction_volatility,
            "months": request.months,
            "simulations": request.simulations,
            "seed": request.seed,
            "runway_expense_mode": "reduced expense scenario",
        },
        warnings=[
            "Runway is modeled against the reduced-expense scenario in this first version to stay conservative and transparent.",
        ],
    )
    return response


def _retirement_paths(
    request: RetirementSimulationRequest,
    retirement_age: int,
    seed: int | None,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    if retirement_age <= request.current_age:
        raise ValueError("retirement_age must be greater than current_age.")
    if request.life_expectancy_age <= retirement_age:
        raise ValueError("life_expectancy_age must be greater than retirement_age.")

    market = _resolved_market_assumptions(
        request.preset,
        request.annual_return_mean,
        request.annual_return_volatility,
        request.annual_inflation_mean,
        request.annual_inflation_volatility,
    )
    total_years = request.life_expectancy_age - request.current_age
    years_to_retirement = retirement_age - request.current_age
    rng = default_rng(seed)
    returns = sample_return_paths(
        rng,
        annual_return_mean=float(market["annual_return_mean"]),
        annual_return_volatility=float(market["annual_return_volatility"]),
        simulations=request.simulations,
        periods=total_years,
        periods_per_year=1,
    )
    inflation = sample_return_paths(
        rng,
        annual_return_mean=float(market["annual_inflation_mean"]),
        annual_return_volatility=float(market["annual_inflation_volatility"]),
        simulations=request.simulations,
        periods=total_years,
        periods_per_year=1,
    )
    cashflows = np.zeros((request.simulations, total_years), dtype=float)
    if years_to_retirement > 0:
        cashflows[:, :years_to_retirement] = request.annual_contributions

    if total_years > years_to_retirement:
        spending = np.full(request.simulations, request.annual_spending_in_retirement, dtype=float)
        for year_index in range(years_to_retirement, total_years):
            if year_index > years_to_retirement:
                spending = spending * (1.0 + inflation[:, year_index - 1])
            cashflows[:, year_index] = -spending

    balances = evolve_balance_paths(request.current_retirement_balance, returns, cashflows, floor_at_zero=False)
    return balances, returns, inflation


def _safe_retirement_age_range(request: RetirementSimulationRequest) -> PercentileBand:
    candidate_start = max(request.current_age + 1, request.retirement_age - 3)
    candidate_end = min(request.life_expectancy_age - 1, request.retirement_age + 3)
    candidates = list(range(candidate_start, candidate_end + 1))
    success_by_age: dict[int, float] = {}
    for index, age in enumerate(candidates):
        balances, _returns, _inflation = _retirement_paths(request, age, None if request.seed is None else request.seed + index + 1)
        retire_index = age - request.current_age
        success = float(np.mean(np.all(balances[:, retire_index:] > 0.0, axis=1)))
        success_by_age[age] = success

    def pick_age(threshold: float) -> float:
        for age in sorted(success_by_age):
            if success_by_age[age] >= threshold:
                return float(age)
        return float(max(success_by_age))

    return PercentileBand(
        p10=pick_age(0.55),
        p50=pick_age(0.7),
        p90=pick_age(0.85),
    )


def run_retirement_simulation(request: RetirementSimulationRequest) -> RetirementSimulationResponse:
    balances, _returns, _inflation = _retirement_paths(request, request.retirement_age, request.seed)
    retire_index = request.retirement_age - request.current_age
    failure_mask = balances[:, retire_index:] <= 0.0
    success_probability = float(np.mean(~np.any(failure_mask, axis=1)))

    failure_ages: PercentileBand | None = None
    if np.any(failure_mask):
        first_failures = np.argmax(failure_mask, axis=1)
        failing_rows = np.any(failure_mask, axis=1)
        failure_age_values = request.retirement_age + first_failures[failing_rows]
        failure_ages = _band(failure_age_values.astype(float))

    projected_balance_over_time = []
    for year_index in range(balances.shape[1]):
        age = request.current_age + year_index + 1
        p10, p50, p90 = percentile_triplet(balances[:, year_index])
        projected_balance_over_time.append(
            RetirementBalanceResult(age=age, p10_balance=p10, p50_balance=p50, p90_balance=p90)
        )

    market = _resolved_market_assumptions(
        request.preset,
        request.annual_return_mean,
        request.annual_return_volatility,
        request.annual_inflation_mean,
        request.annual_inflation_volatility,
    )
    response = RetirementSimulationResponse(
        probability_of_success_through_life_expectancy=success_probability,
        money_runs_out_age_range=failure_ages,
        projected_balance_over_time=projected_balance_over_time,
        safe_retirement_age_range=_safe_retirement_age_range(request),
        assumptions_used={
            **market,
            "current_retirement_balance": request.current_retirement_balance,
            "annual_contributions": request.annual_contributions,
            "retirement_age": request.retirement_age,
            "current_age": request.current_age,
            "life_expectancy_age": request.life_expectancy_age,
            "annual_spending_in_retirement": request.annual_spending_in_retirement,
            "withdrawal_rate": request.withdrawal_rate,
            "simulations": request.simulations,
            "seed": request.seed,
        },
        warnings=[
            "Retirement spending is inflated year by year after retirement; pre-retirement contributions stay nominal in this first version.",
        ],
    )
    return response


def _retirement_stress_name(mode: str) -> tuple[str, str]:
    mapping = {
        "current": ("Current plan", "Your current retirement plan without extra stress overlays."),
        "early_recession": ("Early recession", "A downturn hits just before or right as retirement begins."),
        "clustered_downturn": ("Clustered downturn", "Several weak market years arrive together near retirement."),
        "job_loss": ("Job loss", "Income and contributions take a hit before retirement."),
        "market_and_expense_shock": ("Market drop + expense spike", "Retirement begins with both weaker markets and higher spending."),
    }
    return mapping[mode]


def _resolved_retirement_market(request: RetirementGuideRequest) -> dict[str, float | str]:
    return _resolved_market_assumptions(
        request.preset,
        request.expected_return,
        request.volatility,
        request.inflation,
        None,
    )


def _retirement_goal_cashflows(
    request: RetirementGuideRequest,
    total_years: int,
) -> np.ndarray:
    cashflows = np.zeros(total_years, dtype=float)
    for goal in request.one_time_retirement_goals:
        goal_index = goal.target_age - request.current_age - 1
        if 0 <= goal_index < total_years:
            cashflows[goal_index] -= goal.amount
    return cashflows


def _retirement_guide_paths(
    request: RetirementGuideRequest,
    retirement_age: int,
    seed: int | None,
    stress_test_mode: str = "none",
) -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    if retirement_age <= request.current_age:
        raise ValueError("target_retirement_age must be greater than current_age.")
    if request.life_expectancy_age <= retirement_age:
        raise ValueError("life_expectancy_age must be greater than target_retirement_age.")

    market = _resolved_retirement_market(request)
    total_years = request.life_expectancy_age - request.current_age
    years_to_retirement = retirement_age - request.current_age
    rng = default_rng(seed)
    returns = sample_return_paths(
        rng,
        annual_return_mean=float(market["annual_return_mean"]),
        annual_return_volatility=float(market["annual_return_volatility"]),
        simulations=request.simulations,
        periods=total_years,
        periods_per_year=1,
    )
    inflation = sample_return_paths(
        rng,
        annual_return_mean=float(market["annual_inflation_mean"]),
        annual_return_volatility=float(market["annual_inflation_volatility"]),
        simulations=request.simulations,
        periods=total_years,
        periods_per_year=1,
    )

    pre_ret_income = np.full(request.simulations, request.annual_income, dtype=float)
    employee_contribution = np.full(request.simulations, request.monthly_retirement_contribution * 12.0, dtype=float)
    retirement_spending = np.full(
        request.simulations,
        (request.desired_retirement_spending_monthly + request.monthly_healthcare_cost_estimate) * 12.0,
        dtype=float,
    )
    guaranteed_income = np.full(
        request.simulations,
        (request.social_security_monthly_estimate + request.pension_monthly_income + request.part_time_retirement_income_monthly)
        * 12.0,
        dtype=float,
    )
    goal_cashflows = _retirement_goal_cashflows(request, total_years)
    cashflows = np.zeros((request.simulations, total_years), dtype=float)

    stress_start = max(0, years_to_retirement - 2)
    for year_index in range(total_years):
        if year_index > 0:
            employee_contribution *= 1.0 + request.contribution_growth
            pre_ret_income *= 1.0 + request.salary_growth
        if year_index >= years_to_retirement and year_index > max(years_to_retirement, 0):
            retirement_spending *= 1.0 + inflation[:, year_index - 1]
            guaranteed_income *= 1.0 + inflation[:, year_index - 1] * 0.6

        if stress_test_mode == "early_recession":
            if stress_start <= year_index < min(total_years, stress_start + 3):
                for offset, delta in enumerate([-0.16, -0.08, -0.03]):
                    if year_index == stress_start + offset:
                        returns[:, year_index] = np.clip(returns[:, year_index] + delta, -0.99, None)
        elif stress_test_mode == "clustered_downturn":
            if stress_start + 1 <= year_index < min(total_years, stress_start + 4):
                for offset, delta in enumerate([-0.12, -0.09, -0.06]):
                    if year_index == stress_start + 1 + offset:
                        returns[:, year_index] = np.clip(returns[:, year_index] + delta, -0.99, None)
        elif stress_test_mode == "job_loss" and year_index < min(years_to_retirement, 2):
            if year_index == 0:
                pre_ret_income *= 0.55
                employee_contribution *= 0.0
            elif year_index == 1:
                pre_ret_income *= 0.8
                employee_contribution *= 0.5
        elif stress_test_mode == "market_and_expense_shock":
            if year_index == stress_start:
                returns[:, year_index] = np.clip(returns[:, year_index] - 0.18, -0.99, None)
                retirement_spending *= 1.08
            elif year_index == min(total_years - 1, stress_start + 1):
                returns[:, year_index] = np.clip(returns[:, year_index] - 0.07, -0.99, None)
                retirement_spending *= 1.04

        if year_index < years_to_retirement:
            employer_match = pre_ret_income * request.employer_match_rate
            cashflows[:, year_index] = employee_contribution + employer_match
        else:
            net_withdrawal = retirement_spending - guaranteed_income
            cashflows[:, year_index] = -net_withdrawal

        cashflows[:, year_index] += goal_cashflows[year_index]

    starting_balance = request.current_retirement_savings + request.taxable_account_balance
    balances = evolve_balance_paths(starting_balance, returns, cashflows, floor_at_zero=False)
    return balances, returns, inflation, cashflows


def _retirement_success_probability(
    request: RetirementGuideRequest,
    retirement_age: int,
    monthly_contribution_override: float | None = None,
    spending_override: float | None = None,
    stress_test_mode: str = "none",
    seed_offset: int = 0,
) -> float:
    next_request = request.model_copy(
        update={
            "monthly_retirement_contribution": request.monthly_retirement_contribution
            if monthly_contribution_override is None
            else monthly_contribution_override,
            "desired_retirement_spending_monthly": request.desired_retirement_spending_monthly
            if spending_override is None
            else spending_override,
        }
    )
    balances, _returns, _inflation, _cashflows = _retirement_guide_paths(
        next_request,
        retirement_age,
        None if request.seed is None else request.seed + seed_offset,
        stress_test_mode=stress_test_mode,
    )
    retire_index = retirement_age - request.current_age
    reserve_floor = request.emergency_reserve_target
    return float(np.mean(np.all(balances[:, retire_index:] > reserve_floor, axis=1)))


def _best_retirement_age(request: RetirementGuideRequest) -> tuple[float, dict[int, float]]:
    candidate_start = max(request.current_age + 1, request.target_retirement_age - 5)
    candidate_end = min(request.life_expectancy_age - 1, request.target_retirement_age + 10)
    success_by_age: dict[int, float] = {}
    for offset, age in enumerate(range(candidate_start, candidate_end + 1)):
        success_by_age[age] = _retirement_success_probability(request, age, seed_offset=offset + 1)

    for age in sorted(success_by_age):
        if success_by_age[age] >= request.target_success_probability:
            return float(age), success_by_age
    best_age = max(success_by_age, key=lambda age: success_by_age[age])
    return float(best_age), success_by_age


def _solve_retirement_monthly_contribution_change(request: RetirementGuideRequest) -> float:
    current_probability = _retirement_success_probability(request, request.target_retirement_age)
    if current_probability >= request.target_success_probability:
        return 0.0

    low = request.monthly_retirement_contribution
    high = max(request.monthly_retirement_contribution + 250.0, 250.0)
    high_probability = _retirement_success_probability(request, request.target_retirement_age, monthly_contribution_override=high)
    while high_probability < request.target_success_probability and high < 25_000:
        low = high
        high *= 1.5
        high_probability = _retirement_success_probability(request, request.target_retirement_age, monthly_contribution_override=high)

    if high_probability < request.target_success_probability:
        return high - request.monthly_retirement_contribution

    for _ in range(14):
        midpoint = (low + high) / 2
        probability = _retirement_success_probability(request, request.target_retirement_age, monthly_contribution_override=midpoint)
        if probability >= request.target_success_probability:
            high = midpoint
        else:
            low = midpoint

    return max(0.0, high - request.monthly_retirement_contribution)


def _retirement_realistic_spending(request: RetirementGuideRequest) -> float:
    current_probability = _retirement_success_probability(request, request.target_retirement_age)
    if current_probability >= request.target_success_probability:
        low = request.desired_retirement_spending_monthly
        high = request.desired_retirement_spending_monthly * 1.5
        for _ in range(14):
            midpoint = (low + high) / 2
            probability = _retirement_success_probability(request, request.target_retirement_age, spending_override=midpoint)
            if probability >= request.target_success_probability:
                low = midpoint
            else:
                high = midpoint
        return low

    low = request.desired_retirement_spending_monthly * 0.5
    high = request.desired_retirement_spending_monthly
    for _ in range(14):
        midpoint = (low + high) / 2
        probability = _retirement_success_probability(request, request.target_retirement_age, spending_override=midpoint)
        if probability >= request.target_success_probability:
            low = midpoint
        else:
            high = midpoint
    return low


def evaluate_retirement_plan(request: RetirementGuideRequest) -> RetirementGuideResponse:
    balances, _returns, inflation, cashflows = _retirement_guide_paths(request, request.target_retirement_age, request.seed)
    retire_index = request.target_retirement_age - request.current_age
    reserve_floor = request.emergency_reserve_target
    success_mask = np.all(balances[:, retire_index:] > reserve_floor, axis=1)
    probability_of_success = float(np.mean(success_mask))
    retirement_balances = balances[:, max(retire_index - 1, 0)]
    ending_balances = balances[:, -1]

    failure_mask = balances[:, retire_index:] <= reserve_floor
    if np.any(failure_mask):
        first_failures = np.argmax(failure_mask, axis=1)
        failing_rows = np.any(failure_mask, axis=1)
        failure_years = first_failures[failing_rows]
        years_portfolio_lasts = float(np.percentile(failure_years, 50))
    else:
        years_portfolio_lasts = float(request.life_expectancy_age - request.target_retirement_age)

    guaranteed_income_monthly = (
        request.social_security_monthly_estimate + request.pension_monthly_income + request.part_time_retirement_income_monthly
    )
    estimated_monthly_withdrawal = max(
        0.0,
        request.desired_retirement_spending_monthly + request.monthly_healthcare_cost_estimate - guaranteed_income_monthly,
    )
    inflation_multiplier = 1.0
    for year_index in range(min(retire_index, inflation.shape[1])):
        inflation_multiplier *= 1.0 + float(np.percentile(inflation[:, year_index], 50))
    inflation_adjusted_target = (estimated_monthly_withdrawal * 12.0 / max(request.withdrawal_rate, 0.0001)) * inflation_multiplier
    estimated_monthly_retirement_income = guaranteed_income_monthly + (float(np.percentile(retirement_balances, 50)) * request.withdrawal_rate / 12.0)
    best_retirement_age, success_by_age = _best_retirement_age(request)
    monthly_savings_change_needed = _solve_retirement_monthly_contribution_change(request)
    realistic_spending = _retirement_realistic_spending(request)

    stress_modes = [
        ("current", "none"),
        ("early_recession", "early_recession"),
        ("clustered_downturn", "clustered_downturn"),
        ("job_loss", "job_loss"),
        ("market_and_expense_shock", "market_and_expense_shock"),
    ]
    stress_test_results: list[RetirementGuideStressResult] = []
    weakest_stress_case: str | None = None
    weakest_stress_probability: float | None = None
    for offset, (result_id, mode) in enumerate(stress_modes):
        stress_balances, _stress_returns, _stress_inflation, _stress_cashflows = _retirement_guide_paths(
            request,
            request.target_retirement_age,
            None if request.seed is None else request.seed + offset + 100,
            stress_test_mode=mode,
        )
        stress_retire_balances = stress_balances[:, max(retire_index - 1, 0)]
        stress_success = float(np.mean(np.all(stress_balances[:, retire_index:] > reserve_floor, axis=1)))
        name, description = _retirement_stress_name(result_id)
        stress_test_results.append(
            RetirementGuideStressResult(
                id=result_id,  # type: ignore[arg-type]
                name=name,
                description=description,
                probability_of_success=stress_success,
                retirement_balance_p50=float(np.percentile(stress_retire_balances, 50)),
                ending_balance_p10=float(np.percentile(stress_balances[:, -1], 10)),
                ending_balance_p50=float(np.percentile(stress_balances[:, -1], 50)),
                ending_balance_p90=float(np.percentile(stress_balances[:, -1], 90)),
            )
        )
        if result_id != "current" and (weakest_stress_probability is None or stress_success < weakest_stress_probability):
            weakest_stress_probability = stress_success
            weakest_stress_case = name

    if probability_of_success >= request.target_success_probability and request.target_retirement_age <= best_retirement_age:
        verdict = "on_track"
        headline = "On track"
        verdict_detail = "The current plan appears capable of supporting retirement on the target schedule."
    elif probability_of_success >= max(0.65, request.target_success_probability - 0.1):
        verdict = "borderline"
        headline = "Borderline"
        verdict_detail = "The plan is close, but a modest setback or spending increase could make retirement feel tight."
    elif request.target_retirement_age < best_retirement_age:
        verdict = "behind_target"
        headline = "Behind target"
        verdict_detail = "The current plan likely needs more time, more savings, or lower retirement spending to become durable."
    else:
        verdict = "early_retirement_tight"
        headline = "Early retirement is possible but tight"
        verdict_detail = "Retiring on the current schedule may work in better paths, but the downside cases are not especially forgiving."

    if weakest_stress_case:
        biggest_risk = f"The biggest risk is a bad return sequence under the {weakest_stress_case.lower()} scenario."
    elif probability_of_success < request.target_success_probability:
        biggest_risk = "The biggest risk is running short later in retirement because withdrawals stay too high for the portfolio size."
    else:
        biggest_risk = "The main risk is a weaker-than-expected return sequence near retirement."

    safest_version = (
        f"Retire around age {int(max(best_retirement_age, request.target_retirement_age + 2))}, "
        f"save about ${request.monthly_retirement_contribution + max(monthly_savings_change_needed, 250):,.0f}/month, "
        f"and hold retirement spending closer to ${realistic_spending:,.0f}/month."
    )

    recommendations = [
        RetirementGuideRecommendation(
            label="Save more each month",
            detail=f"Adding about ${monthly_savings_change_needed:,.0f}/month would move the target-age plan closer to the desired confidence level."
            if monthly_savings_change_needed > 0
            else "Your current monthly retirement savings level is already close to the requested confidence threshold.",
        ),
        RetirementGuideRecommendation(
            label="Retire later",
            detail=f"The earliest safer retirement age under current assumptions is about {int(best_retirement_age)}.",
        ),
        RetirementGuideRecommendation(
            label="Trim retirement spending",
            detail=f"A more realistic retirement spending level at the target confidence is around ${realistic_spending:,.0f}/month.",
        ),
        RetirementGuideRecommendation(
            label="Use part-time income to de-risk the transition",
            detail="Keeping some earned income in the first years of retirement helps most when the main risk is a bad return sequence near retirement.",
        ),
    ]

    alternative_requests = [
        ("current", "Current plan", "Your current assumptions.", request),
        (
            "safest",
            "Safest plan",
            "Later retirement, a bit more saving, and more modest spending.",
            request.model_copy(
                update={
                    "target_retirement_age": min(request.life_expectancy_age - 1, request.target_retirement_age + 3),
                    "monthly_retirement_contribution": request.monthly_retirement_contribution + max(monthly_savings_change_needed, 250.0),
                    "desired_retirement_spending_monthly": min(request.desired_retirement_spending_monthly, realistic_spending),
                }
            ),
        ),
        (
            "balanced",
            "Balanced plan",
            "A lighter change that improves the odds without rewriting the whole plan.",
            request.model_copy(
                update={
                    "target_retirement_age": min(request.life_expectancy_age - 1, request.target_retirement_age + 1),
                    "monthly_retirement_contribution": request.monthly_retirement_contribution + max(monthly_savings_change_needed * 0.5, 100.0),
                }
            ),
        ),
        (
            "stretch",
            "Stretch plan",
            "A more ambitious version that keeps earlier retirement or higher spending in play.",
            request.model_copy(
                update={
                    "target_retirement_age": max(request.current_age + 1, request.target_retirement_age - 2),
                    "desired_retirement_spending_monthly": request.desired_retirement_spending_monthly * 1.05,
                }
            ),
        ),
    ]

    alternative_plans: list[RetirementGuideAlternativePlan] = []
    for offset, (plan_id, label, description, alt_request) in enumerate(alternative_requests):
        alt_balances, _alt_returns, _alt_inflation, _alt_cashflows = _retirement_guide_paths(
            alt_request,
            alt_request.target_retirement_age,
            None if request.seed is None else request.seed + 200 + offset,
        )
        alt_retire_index = alt_request.target_retirement_age - alt_request.current_age
        alt_probability = float(np.mean(np.all(alt_balances[:, alt_retire_index:] > alt_request.emergency_reserve_target, axis=1)))
        alt_retirement_balance = float(np.percentile(alt_balances[:, max(alt_retire_index - 1, 0)], 50))
        if alt_probability >= alt_request.target_success_probability:
            alt_verdict = "On track"
        elif alt_probability >= max(0.65, alt_request.target_success_probability - 0.1):
            alt_verdict = "Borderline"
        else:
            alt_verdict = "Tight"
        alternative_plans.append(
            RetirementGuideAlternativePlan(
                id=plan_id,  # type: ignore[arg-type]
                label=label,
                description=description,
                retirement_age=alt_request.target_retirement_age,
                monthly_contribution=alt_request.monthly_retirement_contribution,
                desired_spending_monthly=alt_request.desired_retirement_spending_monthly,
                probability_of_success=alt_probability,
                projected_savings_at_retirement=alt_retirement_balance,
                verdict=alt_verdict,
            )
        )

    assumptions_used: dict[str, Any] = {
        **_resolved_retirement_market(request),
        "current_age": request.current_age,
        "target_retirement_age": request.target_retirement_age,
        "current_retirement_savings": request.current_retirement_savings,
        "monthly_retirement_contribution": request.monthly_retirement_contribution,
        "annual_income": request.annual_income,
        "desired_retirement_spending_monthly": request.desired_retirement_spending_monthly,
        "employer_match_rate": request.employer_match_rate,
        "salary_growth": request.salary_growth,
        "contribution_growth": request.contribution_growth,
        "social_security_monthly_estimate": request.social_security_monthly_estimate,
        "pension_monthly_income": request.pension_monthly_income,
        "taxable_account_balance": request.taxable_account_balance,
        "monthly_healthcare_cost_estimate": request.monthly_healthcare_cost_estimate,
        "part_time_retirement_income_monthly": request.part_time_retirement_income_monthly,
        "emergency_reserve_target": request.emergency_reserve_target,
        "life_expectancy_age": request.life_expectancy_age,
        "withdrawal_rate": request.withdrawal_rate,
        "simulations": request.simulations,
        "seed": request.seed,
    }
    warnings = [
        "Social Security, pension, and part-time income are modeled as recurring retirement income streams in this version.",
        "Employer match is modeled as a simple percentage of salary rather than provider-specific vesting or caps.",
    ]

    return RetirementGuideResponse(
        summary=RetirementGuideSummary(
            verdict=verdict,  # type: ignore[arg-type]
            headline=headline,
            detail=(
                f"{verdict_detail} Under the current plan, the retirement success probability is {probability_of_success:.1%}, "
                f"the strongest risk is {biggest_risk.lower()}, and the safest next version is to {safest_version.lower()}"
            ),
        ),
        readiness_metrics=RetirementReadinessMetrics(
            projected_savings_at_retirement=float(np.percentile(retirement_balances, 50)),
            inflation_adjusted_retirement_target=inflation_adjusted_target,
            estimated_monthly_retirement_income=estimated_monthly_retirement_income,
            estimated_monthly_withdrawal_amount=estimated_monthly_withdrawal,
            years_portfolio_is_projected_to_last=years_portfolio_lasts,
            probability_of_retirement_success=probability_of_success,
            downside_retirement_outcome=float(np.percentile(ending_balances, 10)),
            best_retirement_age_under_current_plan=best_retirement_age,
            monthly_savings_change_needed=monthly_savings_change_needed,
            target_retirement_age=request.target_retirement_age,
        ),
        simulation_metrics=RetirementGuideSimulationMetrics(
            probability_of_retirement_success=probability_of_success,
            downside_retirement_balance=float(np.percentile(retirement_balances, 10)),
            median_retirement_balance=float(np.percentile(retirement_balances, 50)),
            upside_retirement_balance=float(np.percentile(retirement_balances, 90)),
            downside_ending_balance=float(np.percentile(ending_balances, 10)),
            median_ending_balance=float(np.percentile(ending_balances, 50)),
            upside_ending_balance=float(np.percentile(ending_balances, 90)),
            weakest_stress_case=weakest_stress_case,
            stress_test_results=stress_test_results,
        ),
        risk_analysis=RetirementGuideRiskAnalysis(
            biggest_risk=biggest_risk,
            safest_version_of_plan=safest_version,
            best_case_interpretation=f"In stronger paths, retirement begins with about ${np.percentile(retirement_balances, 90):,.0f} and still ends with solid remaining assets.",
            base_case_interpretation=f"The middle path retires with about ${np.percentile(retirement_balances, 50):,.0f} and ends around ${np.percentile(ending_balances, 50):,.0f}.",
            downside_case_interpretation=f"In weaker paths, retirement starts closer to ${np.percentile(retirement_balances, 10):,.0f} and can end near ${np.percentile(ending_balances, 10):,.0f}.",
        ),
        recommendations=recommendations,
        alternative_plans=alternative_plans,
        assumptions_used=assumptions_used,
        warnings=warnings,
    )


def _project_total_costs(
    estimated_cost: float,
    cost_overrun_mean: float,
    cost_overrun_volatility: float,
    timeline_delay_months_mean: float,
    timeline_delay_months_volatility: float,
    financing_rate: float | None,
    financing_term_months: int | None,
    maintenance_follow_on_cost: float,
    simulations: int,
    seed: int | None,
) -> tuple[np.ndarray, np.ndarray]:
    rng = default_rng(seed)
    overrun = rng.normal(loc=cost_overrun_mean, scale=cost_overrun_volatility, size=simulations)
    overrun = np.clip(overrun, -0.95, None)
    delay_months = rng.normal(loc=timeline_delay_months_mean, scale=timeline_delay_months_volatility, size=simulations)
    delay_months = np.clip(delay_months, 0.0, None)
    base_cost = estimated_cost * (1.0 + overrun)
    carrying_cost = delay_months * estimated_cost * 0.0025
    if financing_rate is not None and financing_term_months is not None:
        monthly_rate = financing_rate / 12.0
        if monthly_rate == 0:
            financed_total = base_cost
        else:
            monthly_payment = _payment_for_loan(float(np.mean(base_cost)), financing_rate, financing_term_months)
            financed_total = np.full(simulations, monthly_payment * financing_term_months)
        financing_cost = financed_total - base_cost
    else:
        financing_cost = np.zeros(simulations, dtype=float)
    total_cost = np.maximum(0.0, base_cost + carrying_cost + financing_cost + maintenance_follow_on_cost)
    return total_cost, delay_months


def run_project_simulation(request: ProjectSimulationRequest) -> ProjectSimulationResponse:
    total_costs, delay_months = _project_total_costs(
        estimated_cost=request.estimated_project_cost,
        cost_overrun_mean=request.cost_overrun_mean,
        cost_overrun_volatility=request.cost_overrun_volatility,
        timeline_delay_months_mean=request.timeline_delay_months_mean,
        timeline_delay_months_volatility=request.timeline_delay_months_volatility,
        financing_rate=request.financing_rate,
        financing_term_months=request.financing_term_months,
        maintenance_follow_on_cost=request.maintenance_follow_on_cost,
        simulations=request.simulations,
        seed=request.seed,
    )
    budget_limit = request.budget_limit if request.budget_limit is not None else request.estimated_project_cost
    comparison = None
    if request.alternative_scenario is not None:
        alternative_costs, _alternative_delays = _project_total_costs(
            estimated_cost=request.alternative_scenario.estimated_project_cost,
            cost_overrun_mean=request.alternative_scenario.cost_overrun_mean,
            cost_overrun_volatility=request.alternative_scenario.cost_overrun_volatility,
            timeline_delay_months_mean=request.alternative_scenario.timeline_delay_months_mean,
            timeline_delay_months_volatility=request.alternative_scenario.timeline_delay_months_volatility,
            financing_rate=request.alternative_scenario.financing_rate,
            financing_term_months=request.alternative_scenario.financing_term_months,
            maintenance_follow_on_cost=request.alternative_scenario.maintenance_follow_on_cost,
            simulations=request.simulations,
            seed=None if request.seed is None else request.seed + 1,
        )
        primary_median = float(np.percentile(total_costs, 50))
        alternative_median = float(np.percentile(alternative_costs, 50))
        comparison = ProjectAlternativeComparison(
            primary_label="primary",
            alternative_label=request.alternative_scenario.label,
            lower_cost_option="primary" if primary_median <= alternative_median else request.alternative_scenario.label,
            primary_median_cost=primary_median,
            alternative_median_cost=alternative_median,
        )

    response = ProjectSimulationResponse(
        total_cost_range=_band(total_costs),
        timeline_delay_months_range=_band(delay_months),
        probability_staying_under_budget=float(np.mean(total_costs <= budget_limit)),
        diy_vs_contractor_comparison=comparison,
        assumptions_used={
            "estimated_project_cost": request.estimated_project_cost,
            "budget_limit": budget_limit,
            "cost_overrun_mean": request.cost_overrun_mean,
            "cost_overrun_volatility": request.cost_overrun_volatility,
            "timeline_delay_months_mean": request.timeline_delay_months_mean,
            "timeline_delay_months_volatility": request.timeline_delay_months_volatility,
            "financing_rate": request.financing_rate,
            "financing_term_months": request.financing_term_months,
            "maintenance_follow_on_cost": request.maintenance_follow_on_cost,
            "simulations": request.simulations,
            "seed": request.seed,
        },
        warnings=[
            "Delay cost is modeled as a small carrying cost percentage of project value in this first version.",
        ],
    )
    return response


def _metric_from_result(scenario_type: str, result: Any, ranking_metric: str) -> tuple[float, float | None, float | None, float | None, str]:
    if scenario_type == "house":
        success = result.probability_affording_down_payment_by_year[-1].probability_hit_target
        ending = result.core_simulation.summary.final_p50
        downside = result.core_simulation.summary.final_p10
        summary = format_house_simulation(result)
    elif scenario_type == "retirement":
        success = result.probability_of_success_through_life_expectancy
        ending = result.projected_balance_over_time[-1].p50_balance
        downside = result.projected_balance_over_time[-1].p10_balance
        summary = format_retirement_simulation(result)
    elif scenario_type == "budget":
        success = 1.0 - result.probability_overspending_by_month[-1].probability
        ending = -result.expected_average_monthly_spend
        downside = -result.downside_monthly_spend
        summary = format_budget_simulation(result)
    elif scenario_type == "runway":
        success = result.probability_lasting_months[-1].probability if result.probability_lasting_months else 0.0
        ending = result.runway_months.p50
        downside = result.runway_months.p10
        summary = format_runway_simulation(result)
    elif scenario_type == "project":
        success = result.probability_staying_under_budget
        ending = -result.total_cost_range.p50
        downside = -result.total_cost_range.p90
        summary = format_project_simulation(result)
    else:
        raise ValueError(f"Unsupported decision scenario type '{scenario_type}'.")

    if ranking_metric == "success_probability":
        metric_value = success
    elif ranking_metric == "ending_cash":
        metric_value = ending
    else:
        metric_value = downside
    return metric_value, success, ending, downside, summary


def run_decision_simulation(request: DecisionSimulationRequest) -> DecisionSimulationResponse:
    comparisons: list[ComparisonMetricSnapshot] = []
    warnings: list[str] = []

    for index, scenario in enumerate(request.scenarios):
        scenario_request = scenario.request
        if request.seed is not None and getattr(scenario_request, "seed", None) is None:
            scenario_request = scenario_request.model_copy(update={"seed": request.seed + index})

        if scenario.scenario_type == "house":
            result = run_house_simulation(scenario_request)
        elif scenario.scenario_type == "budget":
            result = run_budget_simulation(scenario_request)
        elif scenario.scenario_type == "runway":
            result = run_runway_simulation(scenario_request)
        elif scenario.scenario_type == "retirement":
            result = run_retirement_simulation(scenario_request)
        elif scenario.scenario_type == "project":
            result = run_project_simulation(scenario_request)
        else:
            raise ValueError(f"Unsupported decision scenario type '{scenario.scenario_type}'.")

        metric_value, success, ending, downside, summary = _metric_from_result(
            scenario.scenario_type,
            result,
            request.ranking_metric,
        )
        comparisons.append(
            ComparisonMetricSnapshot(
                scenario_name=scenario.scenario_name,
                scenario_type=scenario.scenario_type,
                metric_value=metric_value,
                success_probability=success,
                ending_value=ending,
                downside_value=downside,
                summary=summary,
            )
        )

    winner = max(comparisons, key=lambda item: item.metric_value)
    if len(comparisons) >= 2:
        runner_up = sorted(comparisons, key=lambda item: item.metric_value, reverse=True)[1]
        tradeoff_summary = (
            f"{winner.scenario_name} ranks highest on {request.ranking_metric}; "
            f"{runner_up.scenario_name} is the closest alternative."
        )
    else:
        tradeoff_summary = f"{winner.scenario_name} is the only scenario evaluated."

    response = DecisionSimulationResponse(
        comparisons=comparisons,
        winning_scenario=winner.scenario_name,
        tradeoff_summary=tradeoff_summary,
        assumptions_used={
            "comparison_horizon": request.comparison_horizon,
            "ranking_metric": request.ranking_metric,
            "scenario_count": len(request.scenarios),
            "seed": request.seed,
        },
        warnings=warnings,
    )
    return response
