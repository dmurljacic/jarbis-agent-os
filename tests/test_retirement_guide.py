from simulations.scenario_runner import evaluate_retirement_plan
from simulations.scenario_schema import RetirementGuideRequest


def build_request(**overrides: object) -> RetirementGuideRequest:
    payload = {
        "current_age": 38,
        "target_retirement_age": 62,
        "current_retirement_savings": 280000.0,
        "monthly_retirement_contribution": 1800.0,
        "annual_income": 165000.0,
        "desired_retirement_spending_monthly": 6500.0,
        "employer_match_rate": 0.04,
        "salary_growth": 0.03,
        "contribution_growth": 0.02,
        "social_security_monthly_estimate": 2400.0,
        "pension_monthly_income": 0.0,
        "taxable_account_balance": 90000.0,
        "monthly_healthcare_cost_estimate": 900.0,
        "part_time_retirement_income_monthly": 0.0,
        "emergency_reserve_target": 30000.0,
        "life_expectancy_age": 90,
        "withdrawal_rate": 0.04,
        "target_success_probability": 0.8,
        "preset": "balanced",
        "simulations": 300,
        "seed": 42,
    }
    payload.update(overrides)
    return RetirementGuideRequest.model_validate(payload)


def test_retirement_guide_returns_core_sections() -> None:
    response = evaluate_retirement_plan(build_request())

    assert response.summary.headline
    assert response.readiness_metrics.projected_savings_at_retirement > 0
    assert response.simulation_metrics.stress_test_results
    assert response.alternative_plans


def test_retirement_guide_more_savings_improves_readiness() -> None:
    base = evaluate_retirement_plan(build_request(monthly_retirement_contribution=1200.0))
    improved = evaluate_retirement_plan(build_request(monthly_retirement_contribution=2500.0))

    assert improved.readiness_metrics.projected_savings_at_retirement > base.readiness_metrics.projected_savings_at_retirement


def test_retirement_guide_handles_ambitious_early_retirement_as_tighter() -> None:
    response = evaluate_retirement_plan(
        build_request(
            target_retirement_age=52,
            desired_retirement_spending_monthly=9000.0,
            monthly_retirement_contribution=1200.0,
        )
    )

    assert response.summary.verdict in {"borderline", "behind_target", "early_retirement_tight"}
