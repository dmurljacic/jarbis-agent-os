from simulations.scenario_runner import evaluate_home_purchase
from simulations.scenario_schema import HomeAffordabilityRequest


def build_request(**overrides: object) -> HomeAffordabilityRequest:
    payload = {
        "home_price": 700000.0,
        "down_payment_percent": 0.2,
        "mortgage_interest_rate": 0.0675,
        "loan_term_years": 30,
        "household_gross_monthly_income": 14000.0,
        "existing_monthly_debt_payments": 750.0,
        "current_liquid_savings": 220000.0,
        "emergency_fund_target_floor": 40000.0,
        "expected_income_growth": 0.03,
        "moving_furnishing_costs": 15000.0,
        "immediate_repair_costs": 10000.0,
        "planning_horizon_years": 10,
        "simulations": 300,
        "seed": 42,
    }
    payload.update(overrides)
    return HomeAffordabilityRequest.model_validate(payload)


def test_home_affordability_evaluation_returns_core_sections() -> None:
    response = evaluate_home_purchase(build_request())

    assert response.summary.headline
    assert response.affordability_metrics.monthly_total_housing_cost > 0
    assert response.simulation_metrics.stress_test_results
    assert response.alternative_plans


def test_home_affordability_flags_negative_post_close_cash_as_not_safe() -> None:
    response = evaluate_home_purchase(
        build_request(
            current_liquid_savings=90000.0,
            moving_furnishing_costs=25000.0,
            immediate_repair_costs=20000.0,
        )
    )

    assert response.affordability_metrics.post_close_cash_remaining < 0
    assert response.summary.verdict == "not_safe_yet"


def test_home_affordability_uses_estimated_fields_when_inputs_are_blank() -> None:
    response = evaluate_home_purchase(
        build_request(
            property_tax_annual=None,
            homeowners_insurance_annual=None,
            monthly_maintenance_reserve=None,
            closing_costs=None,
            monthly_non_housing_living_costs=None,
        )
    )

    assert response.estimated_inputs
    assert "Property tax estimate" in response.estimated_inputs
