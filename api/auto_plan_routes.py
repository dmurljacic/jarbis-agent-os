from __future__ import annotations

from fastapi import APIRouter, HTTPException

from simulations.auto_plan import build_auto_plan
from simulations.auto_plan_schema import AutoPlanRequest, AutoPlanResponse


router = APIRouter(tags=["auto-plan"])


@router.post("/api/auto-plan", response_model=AutoPlanResponse)
def auto_plan(request: AutoPlanRequest) -> AutoPlanResponse:
    try:
        return build_auto_plan(request)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
