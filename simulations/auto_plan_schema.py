from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field

from simulations.presets import DEFAULT_PRESET_NAME
from simulations.schema import ShockEvent


class AutoPlanRequest(BaseModel):
    current_savings: float
    monthly_contribution: float
    annual_income: float | None = None
    target_amount: float = Field(..., gt=0.0)
    target_years: int = Field(..., gt=0)
    desired_probability: float = Field(..., ge=0.0, le=1.0)
    risk_preference: str = DEFAULT_PRESET_NAME
    inflation_adjust_target: bool = True
    annual_contribution_growth: float = 0.0
    one_time_shocks: list[ShockEvent] = Field(default_factory=list)
    max_affordable_monthly_contribution: float | None = Field(default=None, ge=0.0)
    minimum_acceptable_target_year: int | None = Field(default=None, gt=0)
    maximum_acceptable_target_year: int | None = Field(default=None, gt=0)
    simulations: int = Field(default=3000, gt=0)
    seed: int | None = None


class AutoPlanCandidate(BaseModel):
    label: str
    preset: str
    monthly_contribution: float
    years: int
    target_amount: float
    projected_probability: float = Field(..., ge=0.0, le=1.0)
    final_p50: float
    final_p90: float
    score: float
    explanation: str
    changed_fields: list[str] = Field(default_factory=list)


class FeasibilityAssessment(BaseModel):
    status: Literal["strong", "workable", "stretched", "unrealistic"]
    constraints_respected: bool
    summary: str
    blockers: list[str] = Field(default_factory=list)


class AutoPlanResponse(BaseModel):
    request: AutoPlanRequest
    recommended_plan: AutoPlanCandidate
    alternative_plans: list[AutoPlanCandidate] = Field(default_factory=list)
    plan_summary: str
    why_this_plan: str
    biggest_lever: str
    realistic_target_assessment: str
    feasibility_assessment: FeasibilityAssessment
    closest_achievable_plan: AutoPlanCandidate | None = None
    warnings: list[str] = Field(default_factory=list)
