from __future__ import annotations

from typing import Any

from simulations.scenario_runner import run_budget_simulation
from simulations.scenario_schema import BudgetSimulationRequest


def run_budget_simulation_agent(request: BudgetSimulationRequest) -> dict[str, Any]:
    return run_budget_simulation(request).model_dump(mode="json")
