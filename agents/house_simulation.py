from __future__ import annotations

from typing import Any

from simulations.scenario_runner import run_house_simulation
from simulations.scenario_schema import HouseSimulationRequest


def run_house_simulation_agent(request: HouseSimulationRequest) -> dict[str, Any]:
    return run_house_simulation(request).model_dump(mode="json")
