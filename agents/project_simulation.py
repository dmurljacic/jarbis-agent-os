from __future__ import annotations

from typing import Any

from simulations.scenario_runner import run_project_simulation
from simulations.scenario_schema import ProjectSimulationRequest


def run_project_simulation_agent(request: ProjectSimulationRequest) -> dict[str, Any]:
    return run_project_simulation(request).model_dump(mode="json")
