from __future__ import annotations

from fastapi import APIRouter, HTTPException

from simulations.scenario_runner import (
    evaluate_retirement_plan,
    run_budget_simulation,
    run_decision_simulation,
    evaluate_home_purchase,
    run_house_simulation,
    run_project_simulation,
    run_retirement_simulation,
    run_runway_simulation,
)
from simulations.scenario_schema import (
    BudgetSimulationRequest,
    BudgetSimulationResponse,
    DecisionSimulationRequest,
    DecisionSimulationResponse,
    HomeAffordabilityRequest,
    HomeAffordabilityResponse,
    RetirementGuideRequest,
    RetirementGuideResponse,
    HouseSimulationRequest,
    HouseSimulationResponse,
    ProjectSimulationRequest,
    ProjectSimulationResponse,
    RetirementSimulationRequest,
    RetirementSimulationResponse,
    RunwaySimulationRequest,
    RunwaySimulationResponse,
)


router = APIRouter(prefix="/api/simulate", tags=["simulations"])


@router.post("/home-affordability", response_model=HomeAffordabilityResponse)
def simulate_home_affordability(request: HomeAffordabilityRequest) -> HomeAffordabilityResponse:
    try:
        return evaluate_home_purchase(request)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/retirement-guide", response_model=RetirementGuideResponse)
def simulate_retirement_guide(request: RetirementGuideRequest) -> RetirementGuideResponse:
    try:
        return evaluate_retirement_plan(request)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/house", response_model=HouseSimulationResponse)
def simulate_house(request: HouseSimulationRequest) -> HouseSimulationResponse:
    try:
        return run_house_simulation(request)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/budget", response_model=BudgetSimulationResponse)
def simulate_budget(request: BudgetSimulationRequest) -> BudgetSimulationResponse:
    try:
        return run_budget_simulation(request)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/runway", response_model=RunwaySimulationResponse)
def simulate_runway(request: RunwaySimulationRequest) -> RunwaySimulationResponse:
    try:
        return run_runway_simulation(request)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/retirement", response_model=RetirementSimulationResponse)
def simulate_retirement(request: RetirementSimulationRequest) -> RetirementSimulationResponse:
    try:
        return run_retirement_simulation(request)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/project", response_model=ProjectSimulationResponse)
def simulate_project(request: ProjectSimulationRequest) -> ProjectSimulationResponse:
    try:
        return run_project_simulation(request)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/decision", response_model=DecisionSimulationResponse)
def simulate_decision(request: DecisionSimulationRequest) -> DecisionSimulationResponse:
    try:
        return run_decision_simulation(request)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
