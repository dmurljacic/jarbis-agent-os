from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from simulations.presets import DEFAULT_PRESET_NAME, get_preset_config


_baseline = get_preset_config(DEFAULT_PRESET_NAME)

SIMULATION_INPUT_EXAMPLE = {
    "current_savings": 85000.0,
    "monthly_contribution": 1800.0,
    "annual_contribution_growth": 0.03,
    "annual_salary_growth": 0.03,
    "annual_income": 165000.0,
    "annual_expenses": 118000.0,
    "recurring_extra_expenses": 450.0,
    "target_amount": 250000.0,
    "years": 10,
    "simulations": 10000,
    "annual_return_mean": _baseline.annual_return_mean,
    "annual_return_volatility": _baseline.annual_return_volatility,
    "annual_inflation_mean": _baseline.annual_inflation_mean,
    "annual_inflation_volatility": _baseline.annual_inflation_volatility,
    "inflation_adjust_target": True,
    "minimum_reserve_floor": 25000.0,
    "max_drawdown_tolerance": 0.35,
    "reserve_floor_is_hard_constraint": True,
    "one_time_shocks": [
        {
            "year": 3,
            "amount": -35000.0,
            "probability": 0.35,
            "label": "Major home repair",
        }
    ],
    "one_time_bonuses": [
        {
            "year": 2,
            "amount": 12000.0,
            "probability": 0.8,
            "label": "Annual bonus",
        }
    ],
    "contribution_pause_periods": [
        {
            "start_year": 4,
            "end_year": 4,
            "contribution_multiplier": 0.0,
            "label": "Parental leave pause",
        }
    ],
    "temporary_expense_phases": [
        {
            "start_year": 5,
            "end_year": 6,
            "annual_amount": 9000.0,
            "label": "Childcare phase",
        }
    ],
    "milestones": [
        {
            "name": "Emergency fund",
            "target_amount": 30000.0,
            "target_year": 2,
        },
        {
            "name": "Down payment",
            "target_amount": 100000.0,
            "target_year": 5,
        }
    ],
    "stress_test_mode": "none",
    "preset": DEFAULT_PRESET_NAME,
    "seed": 42,
}

SIMULATION_RESPONSE_EXAMPLE = {
    "inputs": SIMULATION_INPUT_EXAMPLE,
    "yearly_results": [
        {
            "year": 1,
            "p10": 115400.23,
            "p25": 124980.64,
            "p50": 137122.18,
            "p75": 149883.34,
            "p90": 162445.77,
            "probability_hit_target": 0.02,
        },
        {
            "year": 10,
            "p10": 228301.54,
            "p25": 279842.7,
            "p50": 344108.12,
            "p75": 426901.84,
            "p90": 511230.41,
            "probability_hit_target": 0.79,
        },
    ],
    "summary": {
        "final_p10": 228301.54,
        "final_p25": 279842.7,
        "final_p50": 344108.12,
        "final_p75": 426901.84,
        "final_p90": 511230.41,
        "overall_probability_hit_target": 0.79,
        "probability_hit_target_only": 0.83,
        "probability_preserving_reserve_floor": 0.94,
        "probability_ending_above_zero": 0.97,
        "probability_within_drawdown_tolerance": 0.91,
        "shortfall_probability": 0.17,
        "median_shortfall_amount": 18250.0,
        "probability_breaching_reserve_floor": 0.06,
        "median_max_drawdown": 0.19,
        "target_amount_at_horizon_p50": 320815.44,
        "assumptions_used": {
            "preset": "balanced",
            "annual_return_mean": 0.065,
            "annual_return_volatility": 0.12,
            "annual_inflation_mean": 0.025,
            "annual_inflation_volatility": 0.01,
            "simulations": 10000,
            "years": 10,
        },
        "ending_value_histogram": [
            {"start": 200000.0, "end": 250000.0, "count": 1240, "probability": 0.124},
            {"start": 250000.0, "end": 300000.0, "count": 1830, "probability": 0.183},
        ],
        "downside_path": [
            {"year": 1, "balance": 115400.23},
            {"year": 5, "balance": 193220.18},
            {"year": 10, "balance": 228301.54},
        ],
        "milestone_results": [
            {
                "name": "Emergency fund",
                "target_year": 2,
                "target_amount": 30000.0,
                "probability_hit_target": 0.98,
                "median_balance_at_target": 126500.0,
                "median_shortfall_if_missed": 4200.0,
            },
            {
                "name": "Down payment",
                "target_year": 5,
                "target_amount": 100000.0,
                "probability_hit_target": 0.82,
                "median_balance_at_target": 214250.0,
                "median_shortfall_if_missed": 9500.0,
            },
        ],
        "first_failing_milestone_name": "Down payment",
        "first_failing_milestone_probability": 0.82,
        "warnings": [
            "Balances are clamped at 0 and sampled rates are clamped at -99% to avoid impossible states.",
        ],
    },
}


class ShockEvent(BaseModel):
    year: int = Field(..., ge=1)
    amount: float
    probability: float = Field(default=1.0, ge=0.0, le=1.0)
    label: str | None = None


class ContributionPausePeriod(BaseModel):
    start_year: int = Field(..., ge=1)
    end_year: int = Field(..., ge=1)
    contribution_multiplier: float = Field(default=0.0, ge=0.0)
    label: str | None = None


class TemporaryExpensePhase(BaseModel):
    start_year: int = Field(..., ge=1)
    end_year: int = Field(..., ge=1)
    annual_amount: float = Field(..., ge=0.0)
    label: str | None = None


class MilestoneGoal(BaseModel):
    name: str
    target_amount: float = Field(..., gt=0.0)
    target_year: int = Field(..., ge=1)


class SimulationInputs(BaseModel):
    model_config = ConfigDict(json_schema_extra={"example": SIMULATION_INPUT_EXAMPLE})

    current_savings: float
    monthly_contribution: float
    annual_contribution_growth: float = 0.0
    annual_salary_growth: float = 0.0
    annual_income: float | None = None
    annual_expenses: float | None = None
    recurring_extra_expenses: float = 0.0
    target_amount: float = Field(..., gt=0.0)
    years: int = Field(..., gt=0)
    simulations: int = Field(default=10000, gt=0)
    annual_return_mean: float = _baseline.annual_return_mean
    annual_return_volatility: float = Field(default=_baseline.annual_return_volatility, ge=0.0)
    annual_inflation_mean: float = _baseline.annual_inflation_mean
    annual_inflation_volatility: float = Field(default=_baseline.annual_inflation_volatility, ge=0.0)
    inflation_adjust_target: bool = True
    minimum_reserve_floor: float = Field(default=0.0, ge=0.0)
    max_drawdown_tolerance: float | None = Field(default=None, ge=0.0, le=1.0)
    reserve_floor_is_hard_constraint: bool = True
    one_time_shocks: list[ShockEvent] = Field(default_factory=list)
    one_time_bonuses: list[ShockEvent] = Field(default_factory=list)
    contribution_pause_periods: list[ContributionPausePeriod] = Field(default_factory=list)
    temporary_expense_phases: list[TemporaryExpensePhase] = Field(default_factory=list)
    milestones: list[MilestoneGoal] = Field(default_factory=list)
    stress_test_mode: Literal[
        "none",
        "early_recession",
        "clustered_downturn",
        "job_loss",
        "market_and_expense_shock",
    ] = "none"
    preset: str = DEFAULT_PRESET_NAME
    seed: int | None = None


class YearResult(BaseModel):
    year: int = Field(..., ge=1)
    p10: float
    p25: float
    p50: float
    p75: float
    p90: float
    probability_hit_target: float = Field(..., ge=0.0, le=1.0)


class HistogramBucket(BaseModel):
    start: float
    end: float
    count: int = Field(..., ge=0)
    probability: float = Field(..., ge=0.0, le=1.0)


class DownsidePathPoint(BaseModel):
    year: int = Field(..., ge=1)
    balance: float


class MilestoneResult(BaseModel):
    name: str
    target_year: int = Field(..., ge=1)
    target_amount: float
    probability_hit_target: float = Field(..., ge=0.0, le=1.0)
    median_balance_at_target: float
    median_shortfall_if_missed: float = Field(default=0.0, ge=0.0)


class SimulationSummary(BaseModel):
    final_p10: float
    final_p25: float
    final_p50: float
    final_p75: float
    final_p90: float
    overall_probability_hit_target: float = Field(..., ge=0.0, le=1.0)
    probability_hit_target_only: float = Field(..., ge=0.0, le=1.0)
    probability_preserving_reserve_floor: float = Field(..., ge=0.0, le=1.0)
    probability_ending_above_zero: float = Field(..., ge=0.0, le=1.0)
    probability_within_drawdown_tolerance: float | None = Field(default=None, ge=0.0, le=1.0)
    shortfall_probability: float = Field(..., ge=0.0, le=1.0)
    median_shortfall_amount: float = Field(..., ge=0.0)
    probability_breaching_reserve_floor: float = Field(..., ge=0.0, le=1.0)
    median_max_drawdown: float = Field(..., ge=0.0, le=1.0)
    target_amount_at_horizon_p50: float
    assumptions_used: dict[str, float | int | str | None]
    ending_value_histogram: list[HistogramBucket] = Field(default_factory=list)
    downside_path: list[DownsidePathPoint] = Field(default_factory=list)
    milestone_results: list[MilestoneResult] = Field(default_factory=list)
    first_failing_milestone_name: str | None = None
    first_failing_milestone_probability: float | None = Field(default=None, ge=0.0, le=1.0)
    warnings: list[str] = Field(default_factory=list)


class SimulationResponse(BaseModel):
    model_config = ConfigDict(json_schema_extra={"example": SIMULATION_RESPONSE_EXAMPLE})

    inputs: SimulationInputs
    yearly_results: list[YearResult]
    summary: SimulationSummary
