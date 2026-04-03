from __future__ import annotations

from collections import defaultdict
from dataclasses import dataclass
from typing import Iterable

import numpy as np
from numpy.random import Generator

from simulations.schema import (
    ContributionPausePeriod,
    DownsidePathPoint,
    MilestoneGoal,
    MilestoneResult,
    ShockEvent,
    SimulationInputs,
    TemporaryExpensePhase,
)


@dataclass(frozen=True)
class AnnualProfiles:
    returns: np.ndarray
    inflations: np.ndarray
    contributions: np.ndarray
    incomes: np.ndarray
    expenses: np.ndarray
    one_time_cashflows: np.ndarray


def prepare_events_by_year(events: Iterable[ShockEvent], years: int) -> tuple[dict[int, list[ShockEvent]], list[str]]:
    grouped: dict[int, list[ShockEvent]] = defaultdict(list)
    warnings: list[str] = []

    for event in events:
        if event.year > years:
            label = f" ({event.label})" if event.label else ""
            warnings.append(f"Ignored event for year {event.year}{label} because it falls outside the simulation horizon.")
            continue
        grouped[event.year].append(event)

    return dict(grouped), warnings


def _active_pause_multiplier(periods: list[ContributionPausePeriod], year_number: int) -> float:
    active = [period.contribution_multiplier for period in periods if period.start_year <= year_number <= period.end_year]
    if not active:
        return 1.0
    return float(np.prod(active))


def _active_phase_expense(phases: list[TemporaryExpensePhase], year_number: int) -> float:
    return float(sum(phase.annual_amount for phase in phases if phase.start_year <= year_number <= phase.end_year))


def apply_stress_test_overlay(
    inputs: SimulationInputs,
    returns: np.ndarray,
    inflations: np.ndarray,
    contributions: np.ndarray,
    incomes: np.ndarray,
    expenses: np.ndarray,
) -> AnnualProfiles:
    returns = returns.copy()
    inflations = inflations.copy()
    contributions = contributions.copy()
    incomes = incomes.copy()
    expenses = expenses.copy()

    mode = inputs.stress_test_mode
    if mode == "none":
        return AnnualProfiles(
            returns=returns,
            inflations=inflations,
            contributions=contributions,
            incomes=incomes,
            expenses=expenses,
            one_time_cashflows=np.zeros(inputs.years, dtype=float),
        )

    if mode == "early_recession":
        for year_index, delta in enumerate([-0.18, -0.07, -0.03]):
            if year_index < returns.size:
                returns[year_index] = np.clip(returns[year_index] + delta, -0.99, None)
        for year_index in range(min(3, inflations.size)):
            inflations[year_index] = np.clip(inflations[year_index] + 0.01, -0.99, None)
    elif mode == "clustered_downturn":
        cluster_start = 1 if returns.size <= 3 else 2
        for offset, delta in enumerate([-0.12, -0.09, -0.06]):
            year_index = cluster_start + offset
            if year_index < returns.size:
                returns[year_index] = np.clip(returns[year_index] + delta, -0.99, None)
    elif mode == "job_loss":
        if incomes.size > 0:
            incomes[0] *= 0.35
            contributions[0] *= 0.0
        if incomes.size > 1:
            incomes[1] *= 0.7
            contributions[1] *= 0.5
        expenses[: min(2, expenses.size)] += 6_000.0
    elif mode == "market_and_expense_shock":
        if returns.size > 0:
            returns[0] = np.clip(returns[0] - 0.2, -0.99, None)
        if returns.size > 1:
            returns[1] = np.clip(returns[1] - 0.08, -0.99, None)
        inflations[: min(2, inflations.size)] = np.clip(inflations[: min(2, inflations.size)] + 0.012, -0.99, None)
        expenses[: min(2, expenses.size)] += 12_000.0

    return AnnualProfiles(
        returns=returns,
        inflations=inflations,
        contributions=contributions,
        incomes=incomes,
        expenses=expenses,
        one_time_cashflows=np.zeros(inputs.years, dtype=float),
    )


def build_annual_profiles(
    rng: Generator,
    inputs: SimulationInputs,
    return_paths: np.ndarray,
    inflation_paths: np.ndarray,
    shocks_by_year: dict[int, list[ShockEvent]],
    bonuses_by_year: dict[int, list[ShockEvent]],
) -> AnnualProfiles:
    contributions = np.zeros(inputs.years, dtype=float)
    incomes = np.zeros(inputs.years, dtype=float)
    expenses = np.zeros(inputs.years, dtype=float)
    one_time_cashflows = np.zeros(inputs.years, dtype=float)

    annual_contribution = float(inputs.monthly_contribution) * 12.0
    income_level = float(inputs.annual_income) if inputs.annual_income is not None else 0.0
    expense_level = float(inputs.annual_expenses) if inputs.annual_expenses is not None else 0.0

    for year_index in range(inputs.years):
        year_number = year_index + 1
        contribution_multiplier = _active_pause_multiplier(inputs.contribution_pause_periods, year_number)
        contributions[year_index] = annual_contribution * contribution_multiplier
        incomes[year_index] = income_level
        expenses[year_index] = (
            expense_level
            + inputs.recurring_extra_expenses * 12.0
            + _active_phase_expense(inputs.temporary_expense_phases, year_number)
        )

        for shock in shocks_by_year.get(year_number, []):
            if rng.random() <= shock.probability:
                one_time_cashflows[year_index] += shock.amount
        for bonus in bonuses_by_year.get(year_number, []):
            if rng.random() <= bonus.probability:
                one_time_cashflows[year_index] += bonus.amount

        annual_contribution = max(0.0, annual_contribution * (1.0 + inputs.annual_contribution_growth))
        income_level = max(0.0, income_level * (1.0 + inputs.annual_salary_growth))
        expense_level = max(0.0, expense_level * (1.0 + inflation_paths[year_index]))

    stressed = apply_stress_test_overlay(
        inputs,
        return_paths,
        inflation_paths,
        contributions,
        incomes,
        expenses,
    )

    return AnnualProfiles(
        returns=stressed.returns,
        inflations=stressed.inflations,
        contributions=stressed.contributions,
        incomes=stressed.incomes,
        expenses=stressed.expenses,
        one_time_cashflows=one_time_cashflows + stressed.one_time_cashflows,
    )


def milestone_targets(inputs: SimulationInputs) -> list[MilestoneGoal]:
    milestones = sorted(inputs.milestones, key=lambda item: item.target_year)
    synthetic_final = MilestoneGoal(name="Final goal", target_amount=inputs.target_amount, target_year=inputs.years)

    if any(item.target_year == synthetic_final.target_year and np.isclose(item.target_amount, synthetic_final.target_amount) for item in milestones):
        return milestones

    return [*milestones, synthetic_final]


def build_downside_path(balances: np.ndarray) -> list[DownsidePathPoint]:
    if balances.shape[1] == 0:
        return []

    checkpoints = sorted({0, max(0, balances.shape[1] // 2), balances.shape[1] - 1})
    p10_values = np.percentile(balances, 10, axis=0)
    return [
        DownsidePathPoint(year=checkpoint + 1, balance=float(p10_values[checkpoint]))
        for checkpoint in checkpoints
    ]


def summarize_milestones(
    balances: np.ndarray,
    milestone_targets_for_paths: np.ndarray,
    milestones: list[MilestoneGoal],
) -> tuple[list[MilestoneResult], str | None, float | None]:
    results: list[MilestoneResult] = []

    for milestone_index, milestone in enumerate(milestones):
        year_index = min(max(milestone.target_year - 1, 0), balances.shape[1] - 1)
        balances_at_year = balances[:, year_index]
        targets_at_year = milestone_targets_for_paths[:, milestone_index]
        hits = balances_at_year >= targets_at_year
        misses = np.maximum(targets_at_year - balances_at_year, 0.0)
        missed_amounts = misses[misses > 0]

        results.append(
            MilestoneResult(
                name=milestone.name,
                target_year=milestone.target_year,
                target_amount=milestone.target_amount,
                probability_hit_target=float(np.mean(hits)),
                median_balance_at_target=float(np.percentile(balances_at_year, 50)),
                median_shortfall_if_missed=float(np.percentile(missed_amounts, 50)) if missed_amounts.size else 0.0,
            )
        )

    earliest_risk = next((item for item in results if item.probability_hit_target < 0.8), None)
    return (
        results,
        earliest_risk.name if earliest_risk else None,
        earliest_risk.probability_hit_target if earliest_risk else None,
    )
