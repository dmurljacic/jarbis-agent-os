import pytest

from simulations.monte_carlo import run_simulation
from simulations.schema import ContributionPausePeriod, MilestoneGoal, ShockEvent, SimulationInputs


@pytest.fixture
def sample_inputs() -> SimulationInputs:
    return SimulationInputs(
        current_savings=50_000.0,
        monthly_contribution=1_200.0,
        annual_income=None,
        annual_expenses=None,
        target_amount=150_000.0,
        years=6,
        simulations=500,
        annual_return_mean=0.07,
        annual_return_volatility=0.12,
        annual_inflation_mean=0.025,
        annual_inflation_volatility=0.01,
        one_time_shocks=[],
        preset="baseline",
        seed=123,
    )


def test_simulation_runs_without_errors(sample_inputs: SimulationInputs) -> None:
    response = run_simulation(sample_inputs)

    assert response.inputs == sample_inputs
    assert len(response.yearly_results) == sample_inputs.years
    assert response.summary.final_p10 >= 0.0


def test_deterministic_output_with_fixed_seed(sample_inputs: SimulationInputs) -> None:
    response_one = run_simulation(sample_inputs.model_copy(update={"seed": 77}))
    response_two = run_simulation(sample_inputs.model_copy(update={"seed": 77}))

    assert response_one.model_dump(mode="json") == response_two.model_dump(mode="json")


def test_percentiles_are_ordered(sample_inputs: SimulationInputs) -> None:
    response = run_simulation(sample_inputs)

    for year in response.yearly_results:
        assert year.p10 <= year.p50 <= year.p90


def test_probabilities_are_between_zero_and_one(sample_inputs: SimulationInputs) -> None:
    response = run_simulation(sample_inputs)

    assert 0.0 <= response.summary.overall_probability_hit_target <= 1.0
    for year in response.yearly_results:
        assert 0.0 <= year.probability_hit_target <= 1.0


def test_one_time_shocks_change_results() -> None:
    base_inputs = SimulationInputs(
        current_savings=100_000.0,
        monthly_contribution=0.0,
        annual_income=None,
        annual_expenses=None,
        target_amount=10_000_000.0,
        years=4,
        simulations=200,
        annual_return_mean=0.0,
        annual_return_volatility=0.0,
        annual_inflation_mean=0.0,
        annual_inflation_volatility=0.0,
        one_time_shocks=[],
        preset="baseline",
        seed=4,
    )

    response_without_shock = run_simulation(base_inputs)
    response_with_shock = run_simulation(
        base_inputs.model_copy(
            update={
                "one_time_shocks": [
                    ShockEvent(year=2, amount=-15_000.0, probability=1.0, label="Roof repair"),
                ]
            }
        )
    )

    shocked_year = 1
    assert response_with_shock.yearly_results[shocked_year].p50 < response_without_shock.yearly_results[shocked_year].p50
    assert response_with_shock.summary.final_p50 < response_without_shock.summary.final_p50


def test_annual_contribution_growth_increases_outcomes(sample_inputs: SimulationInputs) -> None:
    without_growth = run_simulation(
        sample_inputs.model_copy(
            update={
                "annual_return_mean": 0.0,
                "annual_return_volatility": 0.0,
                "annual_inflation_mean": 0.0,
                "annual_inflation_volatility": 0.0,
                "annual_contribution_growth": 0.0,
            }
        )
    )
    with_growth = run_simulation(
        sample_inputs.model_copy(
            update={
                "annual_return_mean": 0.0,
                "annual_return_volatility": 0.0,
                "annual_inflation_mean": 0.0,
                "annual_inflation_volatility": 0.0,
                "annual_contribution_growth": 0.1,
            }
        )
    )

    assert with_growth.summary.final_p50 > without_growth.summary.final_p50


def test_nominal_target_mode_is_easier_than_inflation_adjusted(sample_inputs: SimulationInputs) -> None:
    inflation_adjusted = run_simulation(sample_inputs.model_copy(update={"inflation_adjust_target": True}))
    nominal_target = run_simulation(sample_inputs.model_copy(update={"inflation_adjust_target": False}))

    assert nominal_target.summary.overall_probability_hit_target >= inflation_adjusted.summary.overall_probability_hit_target


def test_reserve_floor_reduces_success_probability(sample_inputs: SimulationInputs) -> None:
    response = run_simulation(
        sample_inputs.model_copy(
            update={
                "minimum_reserve_floor": 60_000.0,
                "inflation_adjust_target": False,
            }
        )
    )

    assert response.summary.probability_preserving_reserve_floor < 1.0
    assert response.summary.overall_probability_hit_target <= response.summary.probability_hit_target_only


def test_drawdown_tolerance_is_reported_and_can_reduce_success(sample_inputs: SimulationInputs) -> None:
    response = run_simulation(
        sample_inputs.model_copy(
            update={
                "annual_return_mean": 0.02,
                "annual_return_volatility": 0.25,
                "max_drawdown_tolerance": 0.15,
            }
        )
    )

    assert response.summary.probability_within_drawdown_tolerance is not None
    assert response.summary.overall_probability_hit_target <= response.summary.probability_hit_target_only


def test_histogram_is_included_in_summary(sample_inputs: SimulationInputs) -> None:
    response = run_simulation(sample_inputs)

    assert response.summary.ending_value_histogram
    assert sum(bucket.count for bucket in response.summary.ending_value_histogram) == sample_inputs.simulations


def test_contribution_pause_period_reduces_outcomes(sample_inputs: SimulationInputs) -> None:
    base = run_simulation(
        sample_inputs.model_copy(
            update={
                "annual_return_mean": 0.0,
                "annual_return_volatility": 0.0,
                "annual_inflation_mean": 0.0,
                "annual_inflation_volatility": 0.0,
            }
        )
    )
    paused = run_simulation(
        sample_inputs.model_copy(
            update={
                "annual_return_mean": 0.0,
                "annual_return_volatility": 0.0,
                "annual_inflation_mean": 0.0,
                "annual_inflation_volatility": 0.0,
                "contribution_pause_periods": [
                    ContributionPausePeriod(
                        start_year=2,
                        end_year=3,
                        contribution_multiplier=0.0,
                        label="Pause",
                    )
                ],
            }
        )
    )

    assert paused.summary.final_p50 < base.summary.final_p50


def test_bonus_events_increase_outcomes(sample_inputs: SimulationInputs) -> None:
    without_bonus = run_simulation(
        sample_inputs.model_copy(
            update={
                "annual_return_mean": 0.0,
                "annual_return_volatility": 0.0,
                "annual_inflation_mean": 0.0,
                "annual_inflation_volatility": 0.0,
            }
        )
    )
    with_bonus = run_simulation(
        sample_inputs.model_copy(
            update={
                "annual_return_mean": 0.0,
                "annual_return_volatility": 0.0,
                "annual_inflation_mean": 0.0,
                "annual_inflation_volatility": 0.0,
                "one_time_bonuses": [
                    ShockEvent(year=2, amount=10_000.0, probability=1.0, label="Bonus")
                ],
            }
        )
    )

    assert with_bonus.summary.final_p50 > without_bonus.summary.final_p50


def test_milestone_results_are_reported(sample_inputs: SimulationInputs) -> None:
    response = run_simulation(
        sample_inputs.model_copy(
            update={
                "milestones": [
                    MilestoneGoal(name="First milestone", target_amount=70_000.0, target_year=2),
                    MilestoneGoal(name="Second milestone", target_amount=120_000.0, target_year=4),
                ]
            }
        )
    )

    assert response.summary.milestone_results
    assert response.summary.milestone_results[0].name == "First milestone"
    assert response.summary.first_failing_milestone_name in {None, "First milestone", "Second milestone", "Final goal"}


def test_stress_mode_reduces_probability(sample_inputs: SimulationInputs) -> None:
    base = run_simulation(sample_inputs.model_copy(update={"stress_test_mode": "none"}))
    stressed = run_simulation(sample_inputs.model_copy(update={"stress_test_mode": "early_recession"}))

    assert stressed.summary.overall_probability_hit_target <= base.summary.overall_probability_hit_target


def test_reserve_floor_can_be_reported_without_counting_as_plan_failure(sample_inputs: SimulationInputs) -> None:
    with_soft_floor = run_simulation(
        sample_inputs.model_copy(
            update={
                "minimum_reserve_floor": 60_000.0,
                "reserve_floor_is_hard_constraint": False,
                "inflation_adjust_target": False,
            }
        )
    )
    with_hard_floor = run_simulation(
        sample_inputs.model_copy(
            update={
                "minimum_reserve_floor": 60_000.0,
                "reserve_floor_is_hard_constraint": True,
                "inflation_adjust_target": False,
            }
        )
    )

    assert with_soft_floor.summary.probability_breaching_reserve_floor > 0.0
    assert with_soft_floor.summary.overall_probability_hit_target == pytest.approx(
        with_soft_floor.summary.probability_hit_target_only
    )
    assert with_hard_floor.summary.overall_probability_hit_target <= with_soft_floor.summary.overall_probability_hit_target


def test_downside_path_and_shortfall_metrics_are_included(sample_inputs: SimulationInputs) -> None:
    response = run_simulation(sample_inputs)

    assert response.summary.downside_path
    assert response.summary.downside_path[0].year == 1
    assert 0.0 <= response.summary.shortfall_probability <= 1.0
    assert response.summary.median_shortfall_amount >= 0.0
