from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

from simulations.monte_carlo import apply_preset, run_simulation
from simulations.schema import SimulationInputs, SimulationResponse


class SimulationAgentRequest(BaseModel):
    request_type: Literal["savings_goal", "house_down_payment", "project_affordability"]
    inputs: SimulationInputs
    context: dict[str, Any] = Field(default_factory=dict)


class SimulationAgentEnvelope(BaseModel):
    request_type: Literal["savings_goal", "house_down_payment", "project_affordability"]
    normalized_inputs: SimulationInputs
    response: SimulationResponse


def _normalize_inputs(request: SimulationAgentRequest) -> SimulationInputs:
    """Normalize agent request types into the shared simulation input model.

    For now this only adjusts lightweight defaults. Later phases can source values
    from PocketBase, YNAB, or other profile data without changing the simulation engine.
    """

    inputs = request.inputs
    fields_set = getattr(inputs, "model_fields_set", set())

    if request.request_type == "house_down_payment" and "preset" not in fields_set:
        inputs = inputs.model_copy(update={"preset": "conservative"})
    elif request.request_type == "project_affordability" and "preset" not in fields_set:
        inputs = inputs.model_copy(update={"preset": "baseline"})

    resolved_inputs, _assumptions, _warnings = apply_preset(inputs)
    return resolved_inputs


def run_simulation_agent(request: SimulationAgentRequest) -> dict[str, Any]:
    """Return structured JSON only for downstream API or UI consumers."""
    normalized_inputs = _normalize_inputs(request)
    response = run_simulation(normalized_inputs)
    envelope = SimulationAgentEnvelope(
        request_type=request.request_type,
        normalized_inputs=normalized_inputs,
        response=response,
    )
    return envelope.model_dump(mode="json")
