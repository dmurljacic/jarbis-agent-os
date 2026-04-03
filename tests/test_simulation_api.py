from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from api.server import app


@pytest.fixture
def sample_payload() -> dict:
    return {
        "current_savings": 50_000.0,
        "monthly_contribution": 1_200.0,
        "annual_income": None,
        "annual_expenses": None,
        "target_amount": 150_000.0,
        "years": 6,
        "simulations": 500,
        "annual_return_mean": 0.07,
        "annual_return_volatility": 0.12,
        "annual_inflation_mean": 0.025,
        "annual_inflation_volatility": 0.01,
        "one_time_shocks": [],
        "preset": "baseline",
        "seed": 123,
    }


def test_valid_simulation_request_returns_200(sample_payload: dict) -> None:
    with TestClient(app) as client:
        response = client.post("/api/simulate", json=sample_payload)

    assert response.status_code == 200


def test_response_contains_expected_top_level_fields(sample_payload: dict) -> None:
    with TestClient(app) as client:
        response = client.post("/api/simulate", json=sample_payload)

    body = response.json()

    assert "inputs" in body
    assert "yearly_results" in body
    assert "summary" in body
    assert "ending_value_histogram" in body["summary"]
    assert "probability_hit_target_only" in body["summary"]
    assert "probability_preserving_reserve_floor" in body["summary"]
    assert "shortfall_probability" in body["summary"]
    assert "downside_path" in body["summary"]
    assert "milestone_results" in body["summary"]


def test_yearly_results_contain_expected_fields(sample_payload: dict) -> None:
    with TestClient(app) as client:
        response = client.post("/api/simulate", json=sample_payload)

    first_year = response.json()["yearly_results"][0]

    assert "p10" in first_year
    assert "p50" in first_year
    assert "p90" in first_year
    assert "probability_hit_target" in first_year


def test_invalid_request_returns_validation_error(sample_payload: dict) -> None:
    invalid_payload = {**sample_payload, "years": 0}

    with TestClient(app) as client:
        response = client.post("/api/simulate", json=invalid_payload)

    assert response.status_code == 422
    body = response.json()
    assert "detail" in body


def test_fixed_seed_returns_deterministic_output(sample_payload: dict) -> None:
    with TestClient(app) as client:
        response_one = client.post("/api/simulate", json={**sample_payload, "seed": 77})
        response_two = client.post("/api/simulate", json={**sample_payload, "seed": 77})

    assert response_one.status_code == 200
    assert response_two.status_code == 200
    assert response_one.json() == response_two.json()


def test_api_accepts_milestones_and_stress_mode(sample_payload: dict) -> None:
    payload = {
        **sample_payload,
        "stress_test_mode": "market_and_expense_shock",
        "milestones": [
            {"name": "Emergency fund", "target_amount": 25_000.0, "target_year": 2},
            {"name": "Down payment", "target_amount": 80_000.0, "target_year": 4},
        ],
    }

    with TestClient(app) as client:
        response = client.post("/api/simulate", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert body["inputs"]["stress_test_mode"] == "market_and_expense_shock"
    assert len(body["summary"]["milestone_results"]) >= 2
