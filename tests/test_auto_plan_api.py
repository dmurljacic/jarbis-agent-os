from __future__ import annotations

from fastapi.testclient import TestClient

from api.server import app


def test_auto_plan_api_returns_recommendation() -> None:
    payload = {
        "current_savings": 100000,
        "monthly_contribution": 2000,
        "annual_income": 165000,
        "target_amount": 300000,
        "target_years": 10,
        "desired_probability": 0.8,
        "risk_preference": "balanced",
        "inflation_adjust_target": True,
        "annual_contribution_growth": 0.03,
        "one_time_shocks": [],
        "max_affordable_monthly_contribution": 3500,
        "maximum_acceptable_target_year": 18,
        "simulations": 700,
        "seed": 42,
    }

    with TestClient(app) as client:
        response = client.post("/api/auto-plan", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert "recommended_plan" in body
    assert "alternative_plans" in body
    assert "feasibility_assessment" in body


def test_auto_plan_api_validation_error() -> None:
    payload = {
        "current_savings": 100000,
        "monthly_contribution": 2000,
        "target_amount": 300000,
        "target_years": 10,
        "desired_probability": 1.5,
        "risk_preference": "balanced",
    }

    with TestClient(app) as client:
        response = client.post("/api/auto-plan", json=payload)

    assert response.status_code == 422
