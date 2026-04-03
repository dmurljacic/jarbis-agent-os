from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path
import sys
from typing import Iterable

if __package__ in {None, ""}:
    sys.path.append(str(Path(__file__).resolve().parent.parent))

import numpy as np
from numpy.random import Generator, default_rng

from simulations.decision_support import (
    build_annual_profiles,
    build_downside_path,
    milestone_targets,
    prepare_events_by_year,
    summarize_milestones,
)
from simulations.presets import get_preset_config
from simulations.schema import HistogramBucket, ShockEvent, SimulationInputs, SimulationResponse, SimulationSummary, YearResult


MIN_RATE = -0.99
DEFAULT_HISTOGRAM_BUCKETS = 12


@dataclass(frozen=True)
class PathSimulationResult:
    balances: np.ndarray
    cumulative_hits: np.ndarray
    min_balance: float
    max_drawdown: float
    final_target_amount: float
    preserved_reserve_floor: bool
    within_drawdown_tolerance: bool
    milestone_targets: np.ndarray


def annual_rate_to_period_rate(annual_rate: float, periods_per_year: int) -> float:
    """Convert an annualized geometric rate to an approximate per-period rate."""
    if periods_per_year <= 0:
        raise ValueError("periods_per_year must be positive.")
    return (1.0 + annual_rate) ** (1.0 / periods_per_year) - 1.0


def annual_volatility_to_period_volatility(annual_volatility: float, periods_per_year: int) -> float:
    """Scale annual volatility for a shorter period under independent normal shocks."""
    if periods_per_year <= 0:
        raise ValueError("periods_per_year must be positive.")
    return annual_volatility / np.sqrt(periods_per_year)


def sample_return_paths(
    rng: Generator,
    annual_return_mean: float,
    annual_return_volatility: float,
    simulations: int,
    periods: int,
    periods_per_year: int = 1,
) -> np.ndarray:
    """Sample clipped return paths for arbitrary period frequencies."""
    period_mean = annual_rate_to_period_rate(annual_return_mean, periods_per_year)
    period_volatility = annual_volatility_to_period_volatility(annual_return_volatility, periods_per_year)
    return np.clip(
        rng.normal(loc=period_mean, scale=period_volatility, size=(simulations, periods)),
        MIN_RATE,
        None,
    )


def evolve_balance_paths(
    initial_balance: float,
    returns: np.ndarray,
    cashflows: np.ndarray,
    floor_at_zero: bool = True,
) -> np.ndarray:
    """Evolve balances for many paths using shared compound-return math.

    This is the shared Phase 1 foundation for scenario-specific wrappers such as
    house, budget, runway, retirement, and project simulations.
    """

    if returns.shape != cashflows.shape:
        raise ValueError("returns and cashflows must have the same shape.")

    balances = np.zeros_like(returns, dtype=float)
    balance = np.full(returns.shape[0], float(initial_balance), dtype=float)

    for period_index in range(returns.shape[1]):
        balance = balance * (1.0 + returns[:, period_index]) + cashflows[:, period_index]
        if floor_at_zero:
            balance = np.maximum(balance, 0.0)
        balances[:, period_index] = balance

    return balances


def percentile_triplet(values: np.ndarray) -> tuple[float, float, float]:
    percentiles = np.percentile(values, [10, 50, 90])
    return float(percentiles[0]), float(percentiles[1]), float(percentiles[2])


def percentile_summary(values: np.ndarray) -> tuple[float, float, float, float, float]:
    percentiles = np.percentile(values, [10, 25, 50, 75, 90])
    return (
        float(percentiles[0]),
        float(percentiles[1]),
        float(percentiles[2]),
        float(percentiles[3]),
        float(percentiles[4]),
    )


def apply_preset(inputs: SimulationInputs) -> tuple[SimulationInputs, dict[str, float | int | str | None], list[str]]:
    """Resolve preset-driven defaults while preserving explicitly provided inputs."""
    preset = get_preset_config(inputs.preset)
    warnings: list[str] = [
        "Balances are clamped at 0 and sampled rates are clamped at -99% to avoid impossible states.",
    ]
    updates: dict[str, float] = {}
    fields_set = getattr(inputs, "model_fields_set", set())

    if "annual_return_mean" not in fields_set:
        updates["annual_return_mean"] = preset.annual_return_mean
    if "annual_return_volatility" not in fields_set:
        updates["annual_return_volatility"] = preset.annual_return_volatility
    if "annual_inflation_mean" not in fields_set:
        updates["annual_inflation_mean"] = preset.annual_inflation_mean
    if "annual_inflation_volatility" not in fields_set:
        updates["annual_inflation_volatility"] = preset.annual_inflation_volatility

    resolved = inputs.model_copy(update=updates)

    if (resolved.annual_income is None) != (resolved.annual_expenses is None):
        warnings.append(
            "annual_income and annual_expenses are only used when both are provided; partial values are ignored in this first version.",
        )

    assumptions_used: dict[str, float | int | str | None] = {
        "preset": resolved.preset,
        "annual_return_mean": resolved.annual_return_mean,
        "annual_return_volatility": resolved.annual_return_volatility,
        "annual_inflation_mean": resolved.annual_inflation_mean,
        "annual_inflation_volatility": resolved.annual_inflation_volatility,
        "simulations": resolved.simulations,
        "years": resolved.years,
        "seed": resolved.seed,
        "current_savings": resolved.current_savings,
        "monthly_contribution": resolved.monthly_contribution,
        "annual_contribution_growth": resolved.annual_contribution_growth,
        "annual_salary_growth": resolved.annual_salary_growth,
        "annual_income": resolved.annual_income,
        "annual_expenses": resolved.annual_expenses,
        "recurring_extra_expenses": resolved.recurring_extra_expenses,
        "target_amount": resolved.target_amount,
        "inflation_adjust_target": resolved.inflation_adjust_target,
        "minimum_reserve_floor": resolved.minimum_reserve_floor,
        "max_drawdown_tolerance": resolved.max_drawdown_tolerance,
        "reserve_floor_is_hard_constraint": resolved.reserve_floor_is_hard_constraint,
        "shock_count": len(resolved.one_time_shocks),
        "bonus_count": len(resolved.one_time_bonuses),
        "pause_count": len(resolved.contribution_pause_periods),
        "temporary_expense_phase_count": len(resolved.temporary_expense_phases),
        "milestone_count": len(resolved.milestones),
        "stress_test_mode": resolved.stress_test_mode,
    }
    if resolved.minimum_reserve_floor > 0:
        if resolved.reserve_floor_is_hard_constraint:
            warnings.append("Success probability now requires the balance to stay above the reserve floor for the full horizon.")
        else:
            warnings.append("Reserve-floor breaches are reported separately and do not count as automatic plan failure.")
    if resolved.max_drawdown_tolerance is not None:
        warnings.append("Success probability now also respects the maximum drawdown tolerance.")
    if resolved.stress_test_mode != "none":
        warnings.append(f"Stress test mode '{resolved.stress_test_mode}' is active for this simulation.")
    return resolved, assumptions_used, warnings


def _prepare_shocks(shocks: Iterable[ShockEvent], years: int) -> tuple[dict[int, list[ShockEvent]], list[str]]:
    grouped: dict[int, list[ShockEvent]] = defaultdict(list)
    warnings: list[str] = []

    for shock in shocks:
        if shock.year > years:
            label = f" ({shock.label})" if shock.label else ""
            warnings.append(f"Ignored shock for year {shock.year}{label} because it falls outside the simulation horizon.")
            continue
        grouped[shock.year].append(shock)

    return dict(grouped), warnings


def _clamp_rate(rate: float) -> float:
    return max(MIN_RATE, rate)


def _sample_shock_amount(rng: Generator, shocks_for_year: list[ShockEvent]) -> float:
    amount = 0.0
    for shock in shocks_for_year:
        if rng.random() <= shock.probability:
            amount += shock.amount
    return amount


def _resolve_annual_cashflow(inputs: SimulationInputs, expense_level: float | None) -> float:
    annual_cashflow = inputs.monthly_contribution * 12.0
    if inputs.annual_income is not None and inputs.annual_expenses is not None and expense_level is not None:
        annual_cashflow += inputs.annual_income - expense_level
    annual_cashflow -= inputs.recurring_extra_expenses * 12.0
    return annual_cashflow


def simulate_single_path(
    rng: Generator,
    inputs: SimulationInputs,
    shocks_by_year: dict[int, list[ShockEvent]],
    bonuses_by_year: dict[int, list[ShockEvent]],
) -> PathSimulationResult:
    """Simulate one yearly path with phased cash flows, milestones, and optional stress overlays."""
    returns = np.clip(
        rng.normal(loc=inputs.annual_return_mean, scale=inputs.annual_return_volatility, size=inputs.years),
        MIN_RATE,
        None,
    )
    inflations = np.clip(
        rng.normal(loc=inputs.annual_inflation_mean, scale=inputs.annual_inflation_volatility, size=inputs.years),
        MIN_RATE,
        None,
    )

    profiles = build_annual_profiles(rng, inputs, returns, inflations, shocks_by_year, bonuses_by_year)
    balances = np.zeros(inputs.years, dtype=float)
    cumulative_hits = np.zeros(inputs.years, dtype=bool)

    balance = float(inputs.current_savings)
    min_balance = balance
    peak_balance = max(balance, 0.0)
    max_drawdown = 0.0
    target_amount = float(inputs.target_amount)
    milestones = milestone_targets(inputs)
    milestone_targets_for_path = np.zeros(len(milestones), dtype=float)
    milestone_lookup: dict[int, list[tuple[int, float]]] = defaultdict(list)
    for milestone_index, milestone in enumerate(milestones):
        milestone_lookup[milestone.target_year].append((milestone_index, float(milestone.target_amount)))
    has_hit_target = False

    for year_index in range(inputs.years):
        year_number = year_index + 1
        annual_cashflow = (
            profiles.contributions[year_index]
            + profiles.incomes[year_index]
            - profiles.expenses[year_index]
            + profiles.one_time_cashflows[year_index]
        )

        balance = max(0.0, balance * (1.0 + profiles.returns[year_index]) + annual_cashflow)
        min_balance = min(min_balance, balance)
        peak_balance = max(peak_balance, balance)
        if peak_balance > 0:
            max_drawdown = max(max_drawdown, max(0.0, (peak_balance - balance) / peak_balance))
        if inputs.inflation_adjust_target:
            target_amount *= 1.0 + profiles.inflations[year_index]
        has_hit_target = has_hit_target or balance >= target_amount

        balances[year_index] = balance
        cumulative_hits[year_index] = has_hit_target

        for milestone_index, milestone_target in milestone_lookup.get(year_number, []):
            milestone_targets_for_path[milestone_index] = milestone_target * (
                target_amount / inputs.target_amount if inputs.inflation_adjust_target else 1.0
            )

    preserved_reserve_floor = min_balance >= inputs.minimum_reserve_floor
    within_drawdown_tolerance = (
        max_drawdown <= inputs.max_drawdown_tolerance if inputs.max_drawdown_tolerance is not None else True
    )

    return PathSimulationResult(
        balances=balances,
        cumulative_hits=cumulative_hits,
        min_balance=min_balance,
        max_drawdown=max_drawdown,
        final_target_amount=target_amount,
        preserved_reserve_floor=preserved_reserve_floor,
        within_drawdown_tolerance=within_drawdown_tolerance,
        milestone_targets=milestone_targets_for_path,
    )


def build_histogram(values: np.ndarray, bucket_count: int = DEFAULT_HISTOGRAM_BUCKETS) -> list[HistogramBucket]:
    """Build compact ending-outcome buckets for UI histograms without returning raw paths."""
    if values.size == 0:
        return []

    minimum = float(np.min(values))
    maximum = float(np.max(values))
    if np.isclose(minimum, maximum):
        return [
            HistogramBucket(
                start=minimum,
                end=maximum,
                count=int(values.size),
                probability=1.0,
            )
        ]

    counts, edges = np.histogram(values, bins=bucket_count, range=(minimum, maximum))
    total = max(int(values.size), 1)

    return [
        HistogramBucket(
            start=float(edges[index]),
            end=float(edges[index + 1]),
            count=int(count),
            probability=float(count / total),
        )
        for index, count in enumerate(counts)
    ]


def summarize_paths(
    balances: np.ndarray,
    cumulative_hits: np.ndarray,
    reserve_floor_passes: np.ndarray,
    drawdown_passes: np.ndarray,
    max_drawdowns: np.ndarray,
    final_targets: np.ndarray,
    milestone_targets_for_paths: np.ndarray,
    inputs: SimulationInputs,
    assumptions_used: dict[str, float | int | str | None],
    warnings: list[str],
) -> SimulationSummary:
    """Summarize final-path statistics and cumulative target probability."""
    final_balances = balances[:, -1]
    hit_target_only = cumulative_hits[:, -1]
    successful_paths = hit_target_only & drawdown_passes
    if inputs.reserve_floor_is_hard_constraint:
        successful_paths = successful_paths & reserve_floor_passes
    final_p10, final_p25, final_p50, final_p75, final_p90 = percentile_summary(final_balances)
    overall_probability = float(np.mean(successful_paths))
    probability_hit_target_only = float(np.mean(hit_target_only))
    probability_preserving_reserve_floor = float(np.mean(reserve_floor_passes))
    probability_ending_above_zero = float(np.mean(final_balances > 0))
    probability_within_drawdown_tolerance = (
        float(np.mean(drawdown_passes)) if assumptions_used.get("max_drawdown_tolerance") is not None else None
    )
    shortfalls = np.maximum(final_targets - final_balances, 0.0)
    shortfall_probability = float(np.mean(shortfalls > 0))
    median_shortfall_amount = float(np.percentile(shortfalls[shortfalls > 0], 50)) if np.any(shortfalls > 0) else 0.0
    probability_breaching_reserve_floor = float(1.0 - np.mean(reserve_floor_passes))
    median_max_drawdown = float(np.percentile(max_drawdowns, 50))
    target_amount_at_horizon_p50 = float(np.percentile(final_targets, 50))
    milestones = milestone_targets(inputs)
    milestone_results, first_failing_milestone_name, first_failing_milestone_probability = summarize_milestones(
        balances,
        milestone_targets_for_paths,
        milestones,
    )

    return SimulationSummary(
        final_p10=final_p10,
        final_p25=final_p25,
        final_p50=final_p50,
        final_p75=final_p75,
        final_p90=final_p90,
        overall_probability_hit_target=overall_probability,
        probability_hit_target_only=probability_hit_target_only,
        probability_preserving_reserve_floor=probability_preserving_reserve_floor,
        probability_ending_above_zero=probability_ending_above_zero,
        probability_within_drawdown_tolerance=probability_within_drawdown_tolerance,
        shortfall_probability=shortfall_probability,
        median_shortfall_amount=median_shortfall_amount,
        probability_breaching_reserve_floor=probability_breaching_reserve_floor,
        median_max_drawdown=median_max_drawdown,
        target_amount_at_horizon_p50=target_amount_at_horizon_p50,
        assumptions_used=assumptions_used,
        ending_value_histogram=build_histogram(final_balances),
        downside_path=build_downside_path(balances),
        milestone_results=milestone_results,
        first_failing_milestone_name=first_failing_milestone_name,
        first_failing_milestone_probability=first_failing_milestone_probability,
        warnings=warnings,
    )


def build_year_results(balances: np.ndarray, cumulative_hits: np.ndarray) -> list[YearResult]:
    """Build per-year percentile outputs from a set of simulated paths."""
    results: list[YearResult] = []
    percentiles = np.percentile(balances, [10, 25, 50, 75, 90], axis=0)
    hit_probabilities = np.mean(cumulative_hits, axis=0)

    for year_index in range(balances.shape[1]):
        results.append(
            YearResult(
                year=year_index + 1,
                p10=float(percentiles[0, year_index]),
                p25=float(percentiles[1, year_index]),
                p50=float(percentiles[2, year_index]),
                p75=float(percentiles[3, year_index]),
                p90=float(percentiles[4, year_index]),
                probability_hit_target=float(hit_probabilities[year_index]),
            )
        )

    return results


def run_simulation(inputs: SimulationInputs) -> SimulationResponse:
    """Run a transparent Monte Carlo simulation across N paths and Y years.

    This version supports:
    - changing contributions and income over time
    - one-time bonuses and expenses
    - contribution pause periods and temporary expense phases
    - milestone probabilities
    - deterministic stress overlays for downside testing

    Future work can still add:
    - richer cross-asset correlations and historical regime sampling
    - debt, mortgage, and housing-specific affordability models
    - calibration from real Jarbis financial history
    """

    normalized_inputs = SimulationInputs.model_validate(inputs.model_dump(mode="python"))
    resolved_inputs, assumptions_used, warnings = apply_preset(normalized_inputs)
    shocks_by_year, shock_warnings = prepare_events_by_year(resolved_inputs.one_time_shocks, resolved_inputs.years)
    bonuses_by_year, bonus_warnings = prepare_events_by_year(resolved_inputs.one_time_bonuses, resolved_inputs.years)
    warnings = [*warnings, *shock_warnings, *bonus_warnings]

    rng = default_rng(resolved_inputs.seed)
    balances = np.zeros((resolved_inputs.simulations, resolved_inputs.years), dtype=float)
    cumulative_hits = np.zeros((resolved_inputs.simulations, resolved_inputs.years), dtype=bool)
    reserve_floor_passes = np.zeros(resolved_inputs.simulations, dtype=bool)
    drawdown_passes = np.zeros(resolved_inputs.simulations, dtype=bool)
    max_drawdowns = np.zeros(resolved_inputs.simulations, dtype=float)
    final_targets = np.zeros(resolved_inputs.simulations, dtype=float)
    milestone_targets_for_paths = np.zeros((resolved_inputs.simulations, len(milestone_targets(resolved_inputs))), dtype=float)

    for simulation_index in range(resolved_inputs.simulations):
        path_result = simulate_single_path(rng, resolved_inputs, shocks_by_year, bonuses_by_year)
        balances[simulation_index] = path_result.balances
        cumulative_hits[simulation_index] = path_result.cumulative_hits
        reserve_floor_passes[simulation_index] = path_result.preserved_reserve_floor
        drawdown_passes[simulation_index] = path_result.within_drawdown_tolerance
        max_drawdowns[simulation_index] = path_result.max_drawdown
        final_targets[simulation_index] = path_result.final_target_amount
        milestone_targets_for_paths[simulation_index] = path_result.milestone_targets

    summary = summarize_paths(
        balances,
        cumulative_hits,
        reserve_floor_passes,
        drawdown_passes,
        max_drawdowns,
        final_targets,
        milestone_targets_for_paths,
        resolved_inputs,
        assumptions_used,
        warnings,
    )
    yearly_results = build_year_results(balances, cumulative_hits)

    return SimulationResponse(
        inputs=resolved_inputs,
        yearly_results=yearly_results,
        summary=summary,
    )


if __name__ == "__main__":
    example_inputs = SimulationInputs(
        current_savings=85_000.0,
        monthly_contribution=1_800.0,
        annual_income=165_000.0,
        annual_expenses=118_000.0,
        target_amount=250_000.0,
        years=10,
        simulations=5_000,
        preset="baseline",
        seed=42,
        one_time_shocks=[
            ShockEvent(
                year=3,
                amount=-35_000.0,
                probability=0.35,
                label="Major home repair",
            )
        ],
    )
    example_response = run_simulation(example_inputs)
    print(example_response.model_dump_json(indent=2))
