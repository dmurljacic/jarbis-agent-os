from __future__ import annotations

from typing import Any

from simulations.scenario_runner import run_decision_simulation
from simulations.scenario_schema import DecisionSimulationRequest


def run_decision_simulation_agent(request: DecisionSimulationRequest) -> dict[str, Any]:
    return run_decision_simulation(request).model_dump(mode="json")
