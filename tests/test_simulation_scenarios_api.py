from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from api.server import app


@pytest.fixture
def house_payload() -> dict:
    return {
        "current_savings": 40000,
        "monthly_savings": 2000,
        "target_home_price": 450000,
        "years": 5,
        "down_payment_percent": 0.2,
        "mortgage_interest_rate": 0.065,
        "property_tax_annual": 5400,
        "homeowners_insurance_annual": 1800,
        "closing_cost_estimate": 9000,
        "monthly_hoa": 150,
        "monthly_maintenance_reserve": 250,
        "simulations": 300,
        "preset": "baseline",
        "seed": 42,
    }


@pytest.fixture
def home_affordability_payload() -> dict:
    return {
        "home_price": 700000,
        "down_payment_percent": 0.2,
        "mortgage_interest_rate": 0.0675,
        "loan_term_years": 30,
        "property_tax_annual": None,
        "homeowners_insurance_annual": None,
        "monthly_hoa": 0,
        "monthly_maintenance_reserve": None,
        "closing_costs": None,
        "moving_furnishing_costs": 15000,
        "immediate_repair_costs": 10000,
        "household_gross_monthly_income": 14000,
        "existing_monthly_debt_payments": 750,
        "current_liquid_savings": 220000,
        "emergency_fund_target_floor": 40000,
        "expected_income_growth": 0.03,
        "partner_monthly_contribution": 0,
        "monthly_non_housing_living_costs": None,
        "optional_expense_phases": [
            {"start_year": 2, "end_year": 4, "monthly_amount": 1600, "label": "Childcare"}
        ],
        "planning_horizon_years": 10,
        "long_term_goal_amount": None,
        "target_success_probability": 0.75,
        "preset": "balanced",
        "simulations": 300,
        "seed": 42,
    }


@pytest.fixture
def budget_payload() -> dict:
    return {
        "monthly_income": 7000,
        "fixed_monthly_expenses": 3200,
        "variable_monthly_expenses": {"groceries": 900, "travel": 400, "dining": 350},
        "ynab_category_history": {"groceries": [850, 920, 880], "travel": [200, 700, 300]},
        "emergency_spending_shock_amount": 1200,
        "emergency_spending_shock_probability": 0.15,
        "buffer_cash_reserve": 5000,
        "months": 12,
        "simulations": 250,
        "seed": 42,
    }


@pytest.fixture
def runway_payload() -> dict:
    return {
        "cash_savings": 30000,
        "monthly_expenses": 5000,
        "reduced_monthly_expenses": 3800,
        "severance_total": 6000,
        "unemployment_monthly_income": 1200,
        "side_income_monthly": 400,
        "monthly_income_before_disruption": 7000,
        "income_disruption_probability": 1.0,
        "income_disruption_fraction_mean": 1.0,
        "income_disruption_fraction_volatility": 0.0,
        "months": 18,
        "simulations": 250,
        "seed": 42,
    }


@pytest.fixture
def retirement_payload() -> dict:
    return {
        "current_retirement_balance": 250000,
        "annual_contributions": 18000,
        "retirement_age": 62,
        "current_age": 40,
        "life_expectancy_age": 90,
        "annual_spending_in_retirement": 70000,
        "withdrawal_rate": 0.04,
        "simulations": 250,
        "preset": "baseline",
        "seed": 42,
    }


@pytest.fixture
def retirement_guide_payload() -> dict:
    return {
        "current_age": 38,
        "target_retirement_age": 62,
        "current_retirement_savings": 280000,
        "monthly_retirement_contribution": 1800,
        "annual_income": 165000,
        "desired_retirement_spending_monthly": 6500,
        "employer_match_rate": 0.04,
        "salary_growth": 0.03,
        "contribution_growth": 0.02,
        "inflation": None,
        "expected_return": None,
        "volatility": None,
        "social_security_monthly_estimate": 2400,
        "pension_monthly_income": 0,
        "taxable_account_balance": 90000,
        "monthly_healthcare_cost_estimate": 900,
        "one_time_retirement_goals": [{"target_age": 67, "amount": 25000, "label": "Travel fund"}],
        "part_time_retirement_income_monthly": 0,
        "emergency_reserve_target": 30000,
        "life_expectancy_age": 90,
        "withdrawal_rate": 0.04,
        "target_success_probability": 0.8,
        "preset": "balanced",
        "simulations": 300,
        "seed": 42,
    }


@pytest.fixture
def project_payload() -> dict:
    return {
        "estimated_project_cost": 80000,
        "budget_limit": 90000,
        "cost_overrun_mean": 0.12,
        "cost_overrun_volatility": 0.08,
        "timeline_delay_months_mean": 2,
        "timeline_delay_months_volatility": 1,
        "financing_rate": 0.09,
        "financing_term_months": 36,
        "maintenance_follow_on_cost": 3000,
        "simulations": 250,
        "seed": 42,
        "alternative_scenario": {
            "label": "DIY",
            "estimated_project_cost": 60000,
            "cost_overrun_mean": 0.18,
            "cost_overrun_volatility": 0.12,
        },
    }


@pytest.fixture
def decision_payload(house_payload: dict, project_payload: dict) -> dict:
    return {
        "scenarios": [
            {
                "scenario_type": "house",
                "scenario_name": "Buy in 5 years",
                "request": house_payload,
            },
            {
                "scenario_type": "project",
                "scenario_name": "Renovate now",
                "request": project_payload,
            },
        ],
        "comparison_horizon": 5,
        "ranking_metric": "success_probability",
        "seed": 42,
    }


@pytest.mark.parametrize(
    ("path", "payload", "top_keys"),
    [
        ("/api/simulate/home-affordability", "home_affordability_payload", {"summary", "affordability_metrics", "simulation_metrics", "risk_analysis"}),
        ("/api/simulate/house", "house_payload", {"probability_affording_down_payment_by_year", "assumptions_used", "core_simulation"}),
        ("/api/simulate/budget", "budget_payload", {"probability_overspending_by_month", "recommended_cash_buffer", "assumptions_used"}),
        ("/api/simulate/runway", "runway_payload", {"runway_months", "probability_lasting_months", "assumptions_used"}),
        ("/api/simulate/retirement-guide", "retirement_guide_payload", {"summary", "readiness_metrics", "simulation_metrics", "risk_analysis"}),
        ("/api/simulate/retirement", "retirement_payload", {"probability_of_success_through_life_expectancy", "projected_balance_over_time", "assumptions_used"}),
        ("/api/simulate/project", "project_payload", {"total_cost_range", "probability_staying_under_budget", "assumptions_used"}),
        ("/api/simulate/decision", "decision_payload", {"comparisons", "winning_scenario", "assumptions_used"}),
    ],
)
def test_scenario_endpoints_return_expected_shape(request: pytest.FixtureRequest, path: str, payload: str, top_keys: set[str]) -> None:
    with TestClient(app) as client:
        response = client.post(path, json=request.getfixturevalue(payload))

    assert response.status_code == 200
    body = response.json()
    assert top_keys.issubset(body.keys())


@pytest.mark.parametrize(
    ("path", "payload", "invalid_field", "invalid_value"),
    [
        ("/api/simulate/home-affordability", "home_affordability_payload", "home_price", 0),
        ("/api/simulate/house", "house_payload", "years", 0),
        ("/api/simulate/budget", "budget_payload", "months", 0),
        ("/api/simulate/runway", "runway_payload", "income_disruption_probability", 1.5),
        ("/api/simulate/retirement-guide", "retirement_guide_payload", "target_retirement_age", 0),
        ("/api/simulate/retirement", "retirement_payload", "retirement_age", 0),
        ("/api/simulate/project", "project_payload", "estimated_project_cost", 0),
    ],
)
def test_scenario_endpoints_validate_inputs(
    request: pytest.FixtureRequest,
    path: str,
    payload: str,
    invalid_field: str,
    invalid_value: object,
) -> None:
    data = dict(request.getfixturevalue(payload))
    data[invalid_field] = invalid_value

    with TestClient(app) as client:
        response = client.post(path, json=data)

    assert response.status_code == 422
    assert "detail" in response.json()


def test_house_endpoint_is_deterministic(house_payload: dict) -> None:
    with TestClient(app) as client:
        response_one = client.post("/api/simulate/house", json=house_payload)
        response_two = client.post("/api/simulate/house", json=house_payload)

    assert response_one.status_code == 200
    assert response_one.json() == response_two.json()


def test_home_affordability_endpoint_is_deterministic(home_affordability_payload: dict) -> None:
    with TestClient(app) as client:
        response_one = client.post("/api/simulate/home-affordability", json=home_affordability_payload)
        response_two = client.post("/api/simulate/home-affordability", json=home_affordability_payload)

    assert response_one.status_code == 200
    assert response_one.json() == response_two.json()


def test_home_affordability_endpoint_returns_structured_recommendations(home_affordability_payload: dict) -> None:
    with TestClient(app) as client:
        response = client.post("/api/simulate/home-affordability", json=home_affordability_payload)

    assert response.status_code == 200
    body = response.json()
    assert body["summary"]["verdict"] in {"safe_to_buy_now", "affordable_but_tight", "borderline", "not_safe_yet"}
    assert body["recommendations"]
    assert body["alternative_plans"]
    assert body["simulation_metrics"]["stress_test_results"]


def test_retirement_guide_endpoint_is_deterministic(retirement_guide_payload: dict) -> None:
    with TestClient(app) as client:
        response_one = client.post("/api/simulate/retirement-guide", json=retirement_guide_payload)
        response_two = client.post("/api/simulate/retirement-guide", json=retirement_guide_payload)

    assert response_one.status_code == 200
    assert response_one.json() == response_two.json()


def test_retirement_guide_endpoint_returns_structured_recommendations(retirement_guide_payload: dict) -> None:
    with TestClient(app) as client:
        response = client.post("/api/simulate/retirement-guide", json=retirement_guide_payload)

    assert response.status_code == 200
    body = response.json()
    assert body["summary"]["verdict"] in {"on_track", "borderline", "behind_target", "early_retirement_tight"}
    assert body["recommendations"]
    assert body["alternative_plans"]
    assert body["simulation_metrics"]["stress_test_results"]


def test_decision_endpoint_returns_consistent_structure(decision_payload: dict) -> None:
    with TestClient(app) as client:
        response = client.post("/api/simulate/decision", json=decision_payload)

    assert response.status_code == 200
    body = response.json()
    assert isinstance(body["comparisons"], list)
    assert len(body["comparisons"]) == 2
    assert "tradeoff_summary" in body
    assert body["winning_scenario"] in {item["scenario_name"] for item in body["comparisons"]}
