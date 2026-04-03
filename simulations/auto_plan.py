from __future__ import annotations

from dataclasses import dataclass
from math import isclose

from simulations.auto_plan_schema import AutoPlanCandidate, AutoPlanRequest, AutoPlanResponse, FeasibilityAssessment
from simulations.presets import list_presets
from simulations.schema import SimulationInputs, SimulationResponse
from simulations.monte_carlo import run_simulation


RISK_ORDER = ["conservative", "balanced", "growth", "aggressive"]


@dataclass(frozen=True)
class CandidateEvaluation:
    candidate: AutoPlanCandidate
    response: SimulationResponse
    constraints_respected: bool


def _risk_index(preset: str) -> int:
    try:
        return RISK_ORDER.index(preset)
    except ValueError:
        return RISK_ORDER.index("balanced")


def _normalize_risk_preference(name: str) -> str:
    normalized = (name or "balanced").strip().lower()
    return normalized if normalized in RISK_ORDER else "balanced"


def _build_inputs(
    request: AutoPlanRequest,
    *,
    preset: str,
    monthly_contribution: float,
    years: int,
    target_amount: float,
) -> SimulationInputs:
    return SimulationInputs(
        current_savings=request.current_savings,
        monthly_contribution=monthly_contribution,
        annual_contribution_growth=request.annual_contribution_growth,
        annual_income=request.annual_income,
        annual_expenses=None,
        target_amount=target_amount,
        years=years,
        simulations=request.simulations,
        preset=preset,
        inflation_adjust_target=request.inflation_adjust_target,
        one_time_shocks=request.one_time_shocks,
        seed=request.seed,
    )


def _evaluate_constraints(request: AutoPlanRequest, monthly_contribution: float, years: int) -> tuple[bool, list[str]]:
    blockers: list[str] = []
    if request.max_affordable_monthly_contribution is not None and monthly_contribution > request.max_affordable_monthly_contribution:
        blockers.append("Monthly contribution exceeds the stated affordability ceiling.")
    if request.minimum_acceptable_target_year is not None and years < request.minimum_acceptable_target_year:
        blockers.append("Timeline is shorter than the minimum acceptable target year.")
    if request.maximum_acceptable_target_year is not None and years > request.maximum_acceptable_target_year:
        blockers.append("Timeline exceeds the maximum acceptable target year.")
    return len(blockers) == 0, blockers


def _candidate_explanation(label: str, probability: float, request: AutoPlanRequest, monthly_contribution: float, years: int, target_amount: float, preset: str) -> str:
    return (
        f"{label} gives an estimated {probability:.1%} chance of reaching "
        f"{'the inflation-adjusted ' if request.inflation_adjust_target else ''}target of ${target_amount:,.0f} "
        f"with ${monthly_contribution:,.0f}/month over {years} years using the {preset} preset."
    )


def _score_candidate(
    request: AutoPlanRequest,
    probability: float,
    monthly_contribution: float,
    years: int,
    target_amount: float,
    preset: str,
    constraints_respected: bool,
) -> float:
    desired = request.desired_probability
    risk_distance = abs(_risk_index(preset) - _risk_index(_normalize_risk_preference(request.risk_preference)))
    contribution_delta = max(0.0, monthly_contribution - request.monthly_contribution)
    year_delta = max(0, years - request.target_years)
    target_shortfall = max(0.0, request.target_amount - target_amount)

    # Scoring is intentionally transparent rather than clever:
    # 1. Hitting the desired probability matters most.
    # 2. Small contribution increases are preferred over large jumps.
    # 3. Shorter timelines are preferred when probabilities are similar.
    # 4. Preserving the requested target and staying near the chosen risk profile matter.
    score = probability * 1000
    if probability >= desired:
        score += 300
    else:
        score -= (desired - probability) * 900
    score -= contribution_delta * 0.12
    score -= year_delta * 35
    score -= target_shortfall / 1000 * 18
    score -= risk_distance * 45
    if not constraints_respected:
        score -= 500
    return score


def _run_candidate(
    request: AutoPlanRequest,
    *,
    label: str,
    preset: str,
    monthly_contribution: float,
    years: int,
    target_amount: float,
    changed_fields: list[str],
) -> CandidateEvaluation:
    safe_monthly = max(0.0, monthly_contribution)
    safe_years = max(1, years)
    safe_target = max(1_000.0, target_amount)
    simulation_inputs = _build_inputs(
        request,
        preset=preset,
        monthly_contribution=safe_monthly,
        years=safe_years,
        target_amount=safe_target,
    )
    simulation = run_simulation(simulation_inputs)
    constraints_respected, blockers = _evaluate_constraints(request, safe_monthly, safe_years)
    probability = simulation.summary.overall_probability_hit_target
    candidate = AutoPlanCandidate(
        label=label,
        preset=simulation.inputs.preset,
        monthly_contribution=simulation.inputs.monthly_contribution,
        years=simulation.inputs.years,
        target_amount=simulation.inputs.target_amount,
        projected_probability=probability,
        final_p50=simulation.summary.final_p50,
        final_p90=simulation.summary.final_p90,
        score=_score_candidate(
            request,
            probability,
            simulation.inputs.monthly_contribution,
            simulation.inputs.years,
            simulation.inputs.target_amount,
            simulation.inputs.preset,
            constraints_respected,
        ),
        explanation=_candidate_explanation(
            label,
            probability,
            request,
            simulation.inputs.monthly_contribution,
            simulation.inputs.years,
            simulation.inputs.target_amount,
            simulation.inputs.preset,
        ),
        changed_fields=changed_fields,
    )
    if blockers:
        candidate.explanation = f"{candidate.explanation} Constraint note: {' '.join(blockers)}"
    return CandidateEvaluation(candidate=candidate, response=simulation, constraints_respected=constraints_respected)


def _solve_contribution(request: AutoPlanRequest, preset: str, years: int, target_amount: float) -> float | None:
    low = 0.0
    high = max(request.monthly_contribution, 250.0)
    ceiling = request.max_affordable_monthly_contribution or 25_000.0

    while high <= ceiling:
        candidate = _run_candidate(
            request,
            label="Solver contribution candidate",
            preset=preset,
            monthly_contribution=high,
            years=years,
            target_amount=target_amount,
            changed_fields=["monthly_contribution"],
        )
        if candidate.candidate.projected_probability >= request.desired_probability:
            break
        low = high
        high = min(high * 1.6, ceiling + 1)

    if high > ceiling:
        return None

    for _ in range(12):
        midpoint = round((low + high) / 2)
        candidate = _run_candidate(
            request,
            label="Solver contribution candidate",
            preset=preset,
            monthly_contribution=midpoint,
            years=years,
            target_amount=target_amount,
            changed_fields=["monthly_contribution"],
        )
        if candidate.candidate.projected_probability >= request.desired_probability:
            high = midpoint
        else:
            low = midpoint
    return float(int((high + 24) // 25 * 25))


def _solve_years(request: AutoPlanRequest, preset: str, monthly_contribution: float, target_amount: float) -> int | None:
    minimum = request.minimum_acceptable_target_year or 1
    maximum = request.maximum_acceptable_target_year or max(request.target_years + 15, request.target_years)
    low = max(minimum, 1)
    high = max(request.target_years, low)

    while high <= maximum:
        candidate = _run_candidate(
            request,
            label="Solver year candidate",
            preset=preset,
            monthly_contribution=monthly_contribution,
            years=high,
            target_amount=target_amount,
            changed_fields=["years"],
        )
        if candidate.candidate.projected_probability >= request.desired_probability:
            break
        low = high
        high += 2

    if high > maximum:
        return None

    while low + 1 < high:
        midpoint = (low + high) // 2
        candidate = _run_candidate(
            request,
            label="Solver year candidate",
            preset=preset,
            monthly_contribution=monthly_contribution,
            years=midpoint,
            target_amount=target_amount,
            changed_fields=["years"],
        )
        if candidate.candidate.projected_probability >= request.desired_probability:
            high = midpoint
        else:
            low = midpoint
    return int(high)


def _solve_target_amount(request: AutoPlanRequest, preset: str, monthly_contribution: float, years: int) -> float:
    low = max(1_000.0, request.target_amount * 0.2)
    high = request.target_amount
    for _ in range(14):
        midpoint = (low + high) / 2
        candidate = _run_candidate(
            request,
            label="Solver target candidate",
            preset=preset,
            monthly_contribution=monthly_contribution,
            years=years,
            target_amount=midpoint,
            changed_fields=["target_amount"],
        )
        if candidate.candidate.projected_probability >= request.desired_probability:
            low = midpoint
        else:
            high = midpoint
    return float(int(low // 1000 * 1000))


def generate_auto_plan_candidates(request: AutoPlanRequest) -> list[CandidateEvaluation]:
    preferred_preset = _normalize_risk_preference(request.risk_preference)
    candidates: list[CandidateEvaluation] = []

    def add_candidate(evaluation: CandidateEvaluation) -> None:
        for existing in candidates:
            same_probability = isclose(existing.candidate.projected_probability, evaluation.candidate.projected_probability, rel_tol=0, abs_tol=1e-9)
            if (
                existing.candidate.preset == evaluation.candidate.preset
                and existing.candidate.monthly_contribution == evaluation.candidate.monthly_contribution
                and existing.candidate.years == evaluation.candidate.years
                and existing.candidate.target_amount == evaluation.candidate.target_amount
                and same_probability
            ):
                return
        candidates.append(evaluation)

    base = _run_candidate(
        request,
        label="Current plan",
        preset=preferred_preset,
        monthly_contribution=request.monthly_contribution,
        years=request.target_years,
        target_amount=request.target_amount,
        changed_fields=[],
    )
    add_candidate(base)

    contribution_solution = _solve_contribution(request, preferred_preset, request.target_years, request.target_amount)
    if contribution_solution is not None:
        add_candidate(
            _run_candidate(
                request,
                label="Higher contribution / same timeline",
                preset=preferred_preset,
                monthly_contribution=contribution_solution,
                years=request.target_years,
                target_amount=request.target_amount,
                changed_fields=["monthly_contribution"],
            )
        )

    years_solution = _solve_years(request, preferred_preset, request.monthly_contribution, request.target_amount)
    if years_solution is not None:
        add_candidate(
            _run_candidate(
                request,
                label="Same contribution / longer timeline",
                preset=preferred_preset,
                monthly_contribution=request.monthly_contribution,
                years=years_solution,
                target_amount=request.target_amount,
                changed_fields=["years"],
            )
        )

    target_solution = _solve_target_amount(request, preferred_preset, request.monthly_contribution, request.target_years)
    add_candidate(
        _run_candidate(
            request,
            label="Lower target / same timeline",
            preset=preferred_preset,
            monthly_contribution=request.monthly_contribution,
            years=request.target_years,
            target_amount=target_solution,
            changed_fields=["target_amount"],
        )
    )

    preferred_index = _risk_index(preferred_preset)
    for offset in (-1, 1):
        next_index = preferred_index + offset
        if 0 <= next_index < len(RISK_ORDER):
            next_preset = RISK_ORDER[next_index]
            add_candidate(
                _run_candidate(
                    request,
                    label=f"{next_preset.title()} preset / same core plan",
                    preset=next_preset,
                    monthly_contribution=request.monthly_contribution,
                    years=request.target_years,
                    target_amount=request.target_amount,
                    changed_fields=["preset"],
                )
            )

    if contribution_solution is not None and years_solution is not None:
        add_candidate(
            _run_candidate(
                request,
                label="Higher contribution / shorter timeline",
                preset=preferred_preset,
                monthly_contribution=max(request.monthly_contribution, contribution_solution),
                years=max(request.minimum_acceptable_target_year or 1, min(request.target_years, years_solution)),
                target_amount=request.target_amount,
                changed_fields=["monthly_contribution", "years"],
            )
        )

    return sorted(candidates, key=lambda item: item.candidate.score, reverse=True)


def _choose_primary(candidates: list[CandidateEvaluation], desired_probability: float) -> CandidateEvaluation:
    feasible = [item for item in candidates if item.constraints_respected and item.candidate.projected_probability >= desired_probability]
    if feasible:
        return feasible[0]
    constrained = [item for item in candidates if item.constraints_respected]
    return constrained[0] if constrained else candidates[0]


def _build_alternatives(primary: CandidateEvaluation, candidates: list[CandidateEvaluation]) -> list[AutoPlanCandidate]:
    alternatives: list[AutoPlanCandidate] = []
    for item in candidates:
        if item.candidate.label == primary.candidate.label and item.candidate.changed_fields == primary.candidate.changed_fields:
            continue
        if item.candidate.changed_fields == primary.candidate.changed_fields and item.candidate.preset == primary.candidate.preset:
            continue
        if any(existing.changed_fields == item.candidate.changed_fields for existing in alternatives):
            continue
        alternatives.append(item.candidate)
        if len(alternatives) >= 4:
            break
    return alternatives


def _biggest_lever(primary: CandidateEvaluation, base: CandidateEvaluation, alternatives: list[AutoPlanCandidate]) -> str:
    if not alternatives:
        return "The current plan is already the clearest lever to watch."
    ranked = sorted(alternatives, key=lambda item: item.projected_probability - base.candidate.projected_probability, reverse=True)
    top = ranked[0]
    delta = top.projected_probability - base.candidate.projected_probability
    return f"The biggest lever is {top.label.lower()}, which moves success odds by about {delta:.1%} versus the current plan."


def _assess_feasibility(
    request: AutoPlanRequest,
    primary: CandidateEvaluation,
    closest: CandidateEvaluation,
) -> FeasibilityAssessment:
    probability = primary.candidate.projected_probability
    blockers: list[str] = []
    constraints_respected, constraint_blockers = _evaluate_constraints(request, primary.candidate.monthly_contribution, primary.candidate.years)
    blockers.extend(constraint_blockers)

    if constraints_respected and probability >= request.desired_probability + 0.05:
        status = "strong"
        summary = "The goal looks comfortably achievable within the stated boundaries."
    elif constraints_respected and probability >= request.desired_probability - 0.03:
        status = "workable"
        summary = "The goal looks achievable, but the margin for error is moderate."
    elif closest.candidate.projected_probability >= request.desired_probability * 0.75:
        status = "stretched"
        summary = "The goal is possible only with tradeoffs or tighter execution."
    else:
        status = "unrealistic"
        summary = "The goal is not realistic under the current assumptions and boundaries."

    if primary.candidate.projected_probability < request.desired_probability:
        blockers.append("Desired probability is not fully reached by the recommended path.")

    return FeasibilityAssessment(
        status=status,
        constraints_respected=constraints_respected,
        summary=summary,
        blockers=blockers,
    )


def score_candidate_for_tests(candidate: AutoPlanCandidate) -> float:
    return candidate.score


def build_auto_plan(request: AutoPlanRequest) -> AutoPlanResponse:
    candidates = generate_auto_plan_candidates(request)
    primary = _choose_primary(candidates, request.desired_probability)
    base = next((item for item in candidates if item.candidate.label == "Current plan"), candidates[-1])
    closest = max(candidates, key=lambda item: item.candidate.projected_probability)
    alternatives = _build_alternatives(primary, candidates)
    feasibility = _assess_feasibility(request, primary, closest)

    plan_summary = (
        f"To reach a {request.desired_probability:.0%} probability of hitting your "
        f"{'inflation-adjusted ' if request.inflation_adjust_target else ''}target of ${request.target_amount:,.0f}, "
        f"the strongest {primary.candidate.preset} plan is ${primary.candidate.monthly_contribution:,.0f} per month "
        f"for {primary.candidate.years} years."
    )
    if primary.candidate.projected_probability < request.desired_probability:
        plan_summary = (
            f"At the current boundary set, the target is likely too ambitious. The closest plan reaches "
            f"{primary.candidate.projected_probability:.0%} probability with ${primary.candidate.monthly_contribution:,.0f} per month "
            f"over {primary.candidate.years} years."
        )

    realistic_target_assessment = (
        f"A realistic target under the current structure is about ${closest.candidate.target_amount:,.0f} "
        f"at roughly {closest.candidate.projected_probability:.0%} probability."
        if closest.candidate.projected_probability >= request.desired_probability
        else f"The current goal remains stretched; the closest achievable path in this search reaches about {closest.candidate.projected_probability:.0%} probability."
    )

    why_this_plan = (
        "This recommendation was selected because it balances success probability, contribution size, timeline length, "
        "and proximity to your preferred risk level without changing the target more than necessary."
    )

    warnings: list[str] = []
    if request.annual_income is not None and request.max_affordable_monthly_contribution is None:
        warnings.append("No monthly affordability ceiling was provided, so the recommendation uses simulation-first rather than budget-first limits.")
    if primary.candidate.preset == "aggressive" and _normalize_risk_preference(request.risk_preference) != "aggressive":
        warnings.append("The strongest path required a more aggressive preset than the initial preference.")

    return AutoPlanResponse(
        request=request,
        recommended_plan=primary.candidate,
        alternative_plans=alternatives,
        plan_summary=plan_summary,
        why_this_plan=why_this_plan,
        biggest_lever=_biggest_lever(primary, base, alternatives),
        realistic_target_assessment=realistic_target_assessment,
        feasibility_assessment=feasibility,
        closest_achievable_plan=None if primary.candidate.label == closest.candidate.label else closest.candidate,
        warnings=warnings,
    )
