import unittest

from api.server import simulate
from simulations.formatter import format_simulation_response
from simulations.monte_carlo import apply_preset, run_simulation
from simulations.presets import PRESETS
from simulations.schema import ShockEvent, SimulationInputs


def build_inputs(**overrides) -> SimulationInputs:
    payload = {
        "current_savings": 50_000.0,
        "monthly_contribution": 1_200.0,
        "annual_income": None,
        "annual_expenses": None,
        "target_amount": 150_000.0,
        "years": 6,
        "simulations": 500,
        "annual_return_mean": 0.07,
        "annual_return_volatility": 0.12,
        "annual_inflation_mean": 0.025,
        "annual_inflation_volatility": 0.01,
        "one_time_shocks": [],
        "preset": "baseline",
        "seed": 123,
    }
    payload.update(overrides)
    return SimulationInputs(**payload)


class SimulationTests(unittest.TestCase):
    def test_preset_selection(self):
        inputs = SimulationInputs(
            current_savings=10_000.0,
            monthly_contribution=500.0,
            target_amount=80_000.0,
            years=5,
            preset="conservative",
        )

        resolved, assumptions, warnings = apply_preset(inputs)

        self.assertEqual(resolved.annual_return_mean, PRESETS["conservative"].annual_return_mean)
        self.assertEqual(resolved.annual_return_volatility, PRESETS["conservative"].annual_return_volatility)
        self.assertEqual(assumptions["preset"], "conservative")
        self.assertTrue(warnings)

    def test_deterministic_output_when_seed_is_fixed(self):
        response_one = run_simulation(build_inputs(seed=77))
        response_two = run_simulation(build_inputs(seed=77))

        self.assertEqual(response_one.model_dump(mode="json"), response_two.model_dump(mode="json"))

    def test_percentile_ordering(self):
        response = run_simulation(build_inputs())

        for year in response.yearly_results:
            self.assertLessEqual(year.p10, year.p50)
            self.assertLessEqual(year.p50, year.p90)

    def test_probability_range_correctness(self):
        response = run_simulation(build_inputs())

        self.assertGreaterEqual(response.summary.overall_probability_hit_target, 0.0)
        self.assertLessEqual(response.summary.overall_probability_hit_target, 1.0)

        for year in response.yearly_results:
            self.assertGreaterEqual(year.probability_hit_target, 0.0)
            self.assertLessEqual(year.probability_hit_target, 1.0)

    def test_target_probability_is_monotonic(self):
        response = run_simulation(build_inputs())
        probabilities = [year.probability_hit_target for year in response.yearly_results]

        self.assertEqual(probabilities, sorted(probabilities))

    def test_one_time_shocks_change_the_path(self):
        base_inputs = build_inputs(
            current_savings=100_000.0,
            monthly_contribution=0.0,
            target_amount=10_000_000.0,
            years=4,
            simulations=200,
            annual_return_mean=0.0,
            annual_return_volatility=0.0,
            annual_inflation_mean=0.0,
            annual_inflation_volatility=0.0,
            seed=4,
        )
        no_shock = run_simulation(base_inputs)
        with_shock = run_simulation(
            base_inputs.model_copy(
                update={
                    "one_time_shocks": [ShockEvent(year=2, amount=-15_000.0, probability=1.0, label="Roof repair")]
                }
            )
        )

        self.assertAlmostEqual(no_shock.yearly_results[1].p50 - 15_000.0, with_shock.yearly_results[1].p50, places=6)
        self.assertLess(with_shock.yearly_results[1].p50, no_shock.yearly_results[1].p50)

    def test_missing_optional_values(self):
        response = run_simulation(build_inputs(annual_income=None, annual_expenses=None))

        self.assertEqual(len(response.yearly_results), 6)
        self.assertEqual(response.inputs.annual_income, None)
        self.assertEqual(response.inputs.annual_expenses, None)

    def test_api_response_shape(self):
        body = simulate(build_inputs(simulations=100, years=3)).model_dump(mode="json")
        self.assertIn("inputs", body)
        self.assertIn("yearly_results", body)
        self.assertIn("summary", body)
        self.assertEqual(len(body["yearly_results"]), 3)
        self.assertIn("overall_probability_hit_target", body["summary"])

    def test_formatter_outputs_plain_english_summary(self):
        response = run_simulation(build_inputs())
        summary = format_simulation_response(response)

        self.assertIn("Median ending value", summary)
        self.assertIn("Downside case", summary)
        self.assertIn("Upside case", summary)
        self.assertIn("Probability of hitting the target", summary)


if __name__ == "__main__":
    unittest.main()
