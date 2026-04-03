from __future__ import annotations

from simulations.scenario_schema import (
    BudgetSimulationResponse,
    DecisionSimulationResponse,
    HouseSimulationResponse,
    ProjectSimulationResponse,
    RetirementSimulationResponse,
    RunwaySimulationResponse,
)


def _currency(value: float) -> str:
    return f"${value:,.0f}"


def format_house_simulation(response: HouseSimulationResponse) -> str:
    wait_probability = response.buy_now_vs_wait_one_year.wait_one_year_probability
    return (
        f"Down payment target: {_currency(response.down_payment_target)}. "
        f"Wait-one-year probability: {wait_probability:.1%}. "
        f"Median safe home price: {_currency(response.safe_affordability_range.p50)}."
    )


def format_budget_simulation(response: BudgetSimulationResponse) -> str:
    return (
        f"Expected monthly spend: {_currency(response.expected_average_monthly_spend)}. "
        f"Downside monthly spend: {_currency(response.downside_monthly_spend)}. "
        f"Recommended cash buffer: {_currency(response.recommended_cash_buffer)}."
    )


def format_runway_simulation(response: RunwaySimulationResponse) -> str:
    return (
        f"Median runway: {response.runway_months.p50:.1f} months. "
        f"Downside runway: {response.runway_months.p10:.1f} months. "
        f"Emergency fund target: {_currency(response.emergency_fund_recommendation)}."
    )


def format_retirement_simulation(response: RetirementSimulationResponse) -> str:
    return (
        f"Success probability: {response.probability_of_success_through_life_expectancy:.1%}. "
        f"Median safe retirement age: {response.safe_retirement_age_range.p50:.0f}."
    )


def format_project_simulation(response: ProjectSimulationResponse) -> str:
    return (
        f"Median total cost: {_currency(response.total_cost_range.p50)}. "
        f"Probability of staying under budget: {response.probability_staying_under_budget:.1%}."
    )


def format_decision_simulation(response: DecisionSimulationResponse) -> str:
    return (
        f"Winning scenario: {response.winning_scenario}. "
        f"Tradeoff summary: {response.tradeoff_summary}"
    )
