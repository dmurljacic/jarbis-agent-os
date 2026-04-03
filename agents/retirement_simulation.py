from __future__ import annotations

from typing import Any

from simulations.scenario_runner import run_retirement_simulation
from simulations.scenario_schema import RetirementSimulationRequest


def run_retirement_simulation_agent(request: RetirementSimulationRequest) -> dict[str, Any]:
    return run_retirement_simulation(request).model_dump(mode="json")
