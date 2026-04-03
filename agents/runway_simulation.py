from __future__ import annotations

from typing import Any

from simulations.scenario_runner import run_runway_simulation
from simulations.scenario_schema import RunwaySimulationRequest


def run_runway_simulation_agent(request: RunwaySimulationRequest) -> dict[str, Any]:
    return run_runway_simulation(request).model_dump(mode="json")
