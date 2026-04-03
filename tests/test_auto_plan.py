from simulations.auto_plan import build_auto_plan
from simulations.auto_plan_schema import AutoPlanRequest


def build_request(**overrides) -> AutoPlanRequest:
    payload = {
        "current_savings": 100_000.0,
        "monthly_contribution": 2_000.0,
        "annual_income": 165_000.0,
        "target_amount": 300_000.0,
        "target_years": 10,
        "desired_probability": 0.8,
        "risk_preference": "balanced",
        "inflation_adjust_target": True,
        "annual_contribution_growth": 0.03,
        "one_time_shocks": [],
        "max_affordable_monthly_contribution": 3_500.0,
        "maximum_acceptable_target_year": 18,
        "simulations": 800,
        "seed": 42,
    }
    payload.update(overrides)
    return AutoPlanRequest(**payload)


def test_auto_plan_returns_recommendation_for_feasible_goal() -> None:
    response = build_auto_plan(build_request())

    assert response.recommended_plan.projected_probability > 0
    assert response.feasibility_assessment.status in {"strong", "workable", "stretched"}


def test_auto_plan_marks_unrealistic_goals() -> None:
    response = build_auto_plan(
        build_request(
            target_amount=5_000_000.0,
            target_years=4,
            desired_probability=0.9,
            max_affordable_monthly_contribution=2_500.0,
            maximum_acceptable_target_year=6,
        )
    )

    assert response.feasibility_assessment.status == "unrealistic"


def test_candidate_scoring_prefers_lower_contribution_when_probabilities_are_similar() -> None:
    response = build_auto_plan(build_request(desired_probability=0.5))

    recommended = response.recommended_plan
    similar_alternatives = [
        candidate
        for candidate in response.alternative_plans
        if abs(candidate.projected_probability - recommended.projected_probability) <= 0.05
    ]

    if similar_alternatives:
        assert all(recommended.monthly_contribution <= candidate.monthly_contribution + 1e-9 for candidate in similar_alternatives)


def test_constraints_are_respected() -> None:
    max_affordable = 2_400.0
    response = build_auto_plan(build_request(max_affordable_monthly_contribution=max_affordable))

    assert response.recommended_plan.monthly_contribution <= max_affordable


def test_recommended_plan_is_near_threshold_when_feasible() -> None:
    request = build_request(desired_probability=0.7)
    response = build_auto_plan(request)

    if response.feasibility_assessment.status in {"strong", "workable"}:
        assert response.recommended_plan.projected_probability >= request.desired_probability - 0.05


def test_alternatives_are_meaningfully_different_from_primary() -> None:
    response = build_auto_plan(build_request())

    for alternative in response.alternative_plans:
        assert (
            alternative.monthly_contribution != response.recommended_plan.monthly_contribution
            or alternative.years != response.recommended_plan.years
            or alternative.target_amount != response.recommended_plan.target_amount
            or alternative.preset != response.recommended_plan.preset
        )
