from __future__ import annotations

from simulations.schema import SimulationResponse


def _format_currency(value: float) -> str:
    return f"${value:,.0f}"


def format_simulation_response(response: SimulationResponse) -> str:
    """Turn a simulation response into a concise UI-ready English summary."""
    summary = response.summary
    assumptions = summary.assumptions_used
    return (
        f"Median ending value: {_format_currency(summary.final_p50)}. "
        f"Downside case: {_format_currency(summary.final_p10)}. "
        f"Upside case: {_format_currency(summary.final_p90)}. "
        f"Probability of hitting the target: {summary.overall_probability_hit_target:.1%}. "
        f"Assumptions used: preset={assumptions.get('preset')}, "
        f"return mean={assumptions.get('annual_return_mean')}, "
        f"return volatility={assumptions.get('annual_return_volatility')}, "
        f"inflation mean={assumptions.get('annual_inflation_mean')}."
    )
