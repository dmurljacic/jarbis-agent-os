"use client";

import { useMemo, useState } from "react";

import { FeedbackMessage } from "@/components/app/feedback-message";
import { DecisionNextActions } from "@/components/simulator/decision-next-actions";
import { FormattedNumberInput } from "@/components/simulator/formatted-number-input";
import { SimulationProbabilityGauge } from "@/components/simulator/simulation-probability-gauge";
import { SimulationScenarioComparisonChart } from "@/components/simulator/simulation-scenario-comparison-chart";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch, jsonRequest } from "@/lib/api";
import {
  cloneRetirementGuideRequest,
  defaultRetirementGuideForm,
  formatCompactCurrency,
  formatCurrency,
  formatPercent,
  type RetirementGuideRequest,
  type RetirementGuideResponse,
} from "@/lib/simulation";
import type { ScenarioComparisonResult } from "@/lib/simulation-planner";

function verdictTone(verdict: RetirementGuideResponse["summary"]["verdict"]) {
  switch (verdict) {
    case "on_track":
      return "border-emerald-200 bg-emerald-50";
    case "borderline":
      return "border-amber-200 bg-amber-50";
    case "early_retirement_tight":
      return "border-orange-200 bg-orange-50";
    default:
      return "border-rose-200 bg-rose-50";
  }
}

function toStressChartData(response: RetirementGuideResponse): ScenarioComparisonResult[] {
  return response.simulation_metrics.stress_test_results.map((item) => ({
    id: item.id,
    name: item.name,
    description: item.description,
    inputs: {} as ScenarioComparisonResult["inputs"],
    summary: {
      final_p10: item.ending_balance_p10,
      final_p50: item.ending_balance_p50,
      final_p90: item.ending_balance_p90,
      overall_probability_hit_target: item.probability_of_success,
      shortfall_probability: 1 - item.probability_of_success,
      probability_breaching_reserve_floor: 1 - item.probability_of_success,
    },
  }));
}

export function RetirementGuidePlanner() {
  const [form, setForm] = useState<RetirementGuideRequest>(defaultRetirementGuideForm);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<RetirementGuideResponse | null>(null);

  const stressChartData = useMemo(() => (result ? toStressChartData(result) : []), [result]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const response = await apiFetch<RetirementGuideResponse>(
        "/api/simulate/retirement-guide",
        jsonRequest(form, { method: "POST" }),
      );
      setResult(response);
    } catch (submitError) {
      setResult(null);
      setError(submitError instanceof Error ? submitError.message : "Could not evaluate the retirement plan.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      <section>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Retirement guide</CardTitle>
            <CardDescription>
              Turn retirement planning into a decision guide: when you can retire, what spending looks realistic, how durable the plan is, and which change matters most.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-8" onSubmit={handleSubmit}>
              <section className="space-y-4">
                <div>
                  <div className="text-lg font-semibold text-foreground">1. Retirement basics</div>
                  <p className="text-sm text-muted-foreground">Set the target age and the core savings picture first.</p>
                </div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Current age</span>
                    <Input
                      type="number"
                      step="1"
                      value={String(form.current_age)}
                      onChange={(event) => setForm((current) => ({ ...current, current_age: Math.max(0, Number(event.target.value) || 0) }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Target retirement age</span>
                    <Input
                      type="number"
                      step="1"
                      value={String(form.target_retirement_age)}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, target_retirement_age: Math.max(current.current_age + 1, Number(event.target.value) || current.current_age + 1) }))
                      }
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Current retirement savings</span>
                    <FormattedNumberInput
                      value={form.current_retirement_savings}
                      onValueChange={(value) => setForm((current) => ({ ...current, current_retirement_savings: value }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Monthly retirement contribution</span>
                    <FormattedNumberInput
                      value={form.monthly_retirement_contribution}
                      onValueChange={(value) => setForm((current) => ({ ...current, monthly_retirement_contribution: value }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Annual income</span>
                    <FormattedNumberInput
                      value={form.annual_income}
                      onValueChange={(value) => setForm((current) => ({ ...current, annual_income: value }))}
                    />
                  </label>
                </div>
              </section>

              <section className="space-y-4">
                <div>
                  <div className="text-lg font-semibold text-foreground">2. Lifestyle target</div>
                  <p className="text-sm text-muted-foreground">Define the retirement lifestyle you want the plan to support.</p>
                </div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Desired retirement spending / month</span>
                    <FormattedNumberInput
                      value={form.desired_retirement_spending_monthly}
                      onValueChange={(value) => setForm((current) => ({ ...current, desired_retirement_spending_monthly: value }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Social Security / month</span>
                    <FormattedNumberInput
                      value={form.social_security_monthly_estimate}
                      onValueChange={(value) => setForm((current) => ({ ...current, social_security_monthly_estimate: value }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Pension / month</span>
                    <FormattedNumberInput
                      value={form.pension_monthly_income}
                      onValueChange={(value) => setForm((current) => ({ ...current, pension_monthly_income: value }))}
                    />
                  </label>
                </div>
              </section>

              <details open={advancedOpen} onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}>
                <summary className="cursor-pointer list-none rounded-2xl border border-border bg-background px-4 py-3 text-sm font-medium text-foreground">
                  {advancedOpen ? "Hide advanced assumptions" : "Show advanced assumptions"}
                </summary>
                <div className="grid gap-4 pt-4 md:grid-cols-2 xl:grid-cols-3">
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Employer match rate</span>
                    <Input
                      type="number"
                      step="0.01"
                      value={String(form.employer_match_rate)}
                      onChange={(event) => setForm((current) => ({ ...current, employer_match_rate: Number(event.target.value) || 0 }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Salary growth</span>
                    <Input
                      type="number"
                      step="0.001"
                      value={String(form.salary_growth)}
                      onChange={(event) => setForm((current) => ({ ...current, salary_growth: Number(event.target.value) || 0 }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Contribution growth</span>
                    <Input
                      type="number"
                      step="0.001"
                      value={String(form.contribution_growth)}
                      onChange={(event) => setForm((current) => ({ ...current, contribution_growth: Number(event.target.value) || 0 }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Inflation</span>
                    <Input
                      type="number"
                      step="0.001"
                      value={form.inflation ?? ""}
                      onChange={(event) => setForm((current) => ({ ...current, inflation: event.target.value === "" ? null : Number(event.target.value) }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Expected return</span>
                    <Input
                      type="number"
                      step="0.001"
                      value={form.expected_return ?? ""}
                      onChange={(event) => setForm((current) => ({ ...current, expected_return: event.target.value === "" ? null : Number(event.target.value) }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Volatility</span>
                    <Input
                      type="number"
                      step="0.001"
                      value={form.volatility ?? ""}
                      onChange={(event) => setForm((current) => ({ ...current, volatility: event.target.value === "" ? null : Number(event.target.value) }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Taxable account balance</span>
                    <FormattedNumberInput
                      value={form.taxable_account_balance}
                      onValueChange={(value) => setForm((current) => ({ ...current, taxable_account_balance: value }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Healthcare / month</span>
                    <FormattedNumberInput
                      value={form.monthly_healthcare_cost_estimate}
                      onValueChange={(value) => setForm((current) => ({ ...current, monthly_healthcare_cost_estimate: value }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Part-time retirement income / month</span>
                    <FormattedNumberInput
                      value={form.part_time_retirement_income_monthly}
                      onValueChange={(value) => setForm((current) => ({ ...current, part_time_retirement_income_monthly: value }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Emergency reserve target</span>
                    <FormattedNumberInput
                      value={form.emergency_reserve_target}
                      onValueChange={(value) => setForm((current) => ({ ...current, emergency_reserve_target: value }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Withdrawal rate</span>
                    <Input
                      type="number"
                      step="0.001"
                      value={String(form.withdrawal_rate)}
                      onChange={(event) => setForm((current) => ({ ...current, withdrawal_rate: Number(event.target.value) || 0.04 }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Life expectancy age</span>
                    <Input
                      type="number"
                      step="1"
                      value={String(form.life_expectancy_age)}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, life_expectancy_age: Math.max(current.target_retirement_age + 1, Number(event.target.value) || current.life_expectancy_age) }))
                      }
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Success threshold</span>
                    <Input
                      type="number"
                      step="0.01"
                      value={String(form.target_success_probability)}
                      onChange={(event) => setForm((current) => ({ ...current, target_success_probability: Number(event.target.value) || 0.8 }))}
                    />
                  </label>
                </div>
              </details>

              <div className="flex flex-wrap gap-3">
                <Button type="submit" disabled={loading}>
                  {loading ? "Evaluating..." : "Am I on track?"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setForm(cloneRetirementGuideRequest(defaultRetirementGuideForm));
                    setAdvancedOpen(false);
                    setResult(null);
                    setError("");
                  }}
                >
                  Reset
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </section>

      {error ? <FeedbackMessage tone="error" message={error} /> : null}

      <section>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">3. Quick verdict</CardTitle>
            <CardDescription>Plain-English answer to whether retirement is on track, tight, or still behind target.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {result ? (
              <>
                <div className={`rounded-2xl border p-5 ${verdictTone(result.summary.verdict)}`}>
                  <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">{result.summary.headline}</div>
                  <p className="mt-3 text-sm leading-6 text-foreground">{result.summary.detail}</p>
                </div>
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-2xl border border-border bg-background p-4">
                    <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Biggest risk</div>
                    <p className="mt-2 text-sm text-foreground">{result.risk_analysis.biggest_risk}</p>
                  </div>
                  <div className="rounded-2xl border border-border bg-background p-4">
                    <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Safest version</div>
                    <p className="mt-2 text-sm text-foreground">{result.risk_analysis.safest_version_of_plan}</p>
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                Enter your retirement basics and Jarbis will tell you whether the plan is on track, borderline, or still behind.
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Projected savings at retirement</CardTitle></CardHeader>
          <CardContent>
            <div className="text-3xl font-semibold">{result ? formatCompactCurrency(result.readiness_metrics.projected_savings_at_retirement) : "--"}</div>
            <p className="mt-2 text-sm text-muted-foreground">Median savings when retirement begins.</p>
          </CardContent>
        </Card>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Retirement target</CardTitle></CardHeader>
          <CardContent>
            <div className="text-3xl font-semibold">{result ? formatCompactCurrency(result.readiness_metrics.inflation_adjusted_retirement_target) : "--"}</div>
            <p className="mt-2 text-sm text-muted-foreground">Inflation-adjusted portfolio target based on planned withdrawals.</p>
          </CardContent>
        </Card>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Best retirement age</CardTitle></CardHeader>
          <CardContent>
            <div className="text-3xl font-semibold">{result ? result.readiness_metrics.best_retirement_age_under_current_plan.toFixed(0) : "--"}</div>
            <p className="mt-2 text-sm text-muted-foreground">Earliest age that looks safer under the current structure.</p>
          </CardContent>
        </Card>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Savings change needed</CardTitle></CardHeader>
          <CardContent>
            <div className="text-3xl font-semibold">{result ? formatCurrency(result.readiness_metrics.monthly_savings_change_needed) : "--"}</div>
            <p className="mt-2 text-sm text-muted-foreground">Monthly savings increase needed to improve the target-age plan.</p>
          </CardContent>
        </Card>
      </section>

      <section>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">4. Retirement income summary</CardTitle>
            <CardDescription>See how retirement income, withdrawals, and portfolio durability fit together.</CardDescription>
          </CardHeader>
          <CardContent>
            {result ? (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                <div className="rounded-2xl border border-border bg-background p-4 text-sm">
                  <div className="text-muted-foreground">Estimated retirement income / month</div>
                  <div className="mt-1 text-lg font-semibold">{formatCurrency(result.readiness_metrics.estimated_monthly_retirement_income)}</div>
                </div>
                <div className="rounded-2xl border border-border bg-background p-4 text-sm">
                  <div className="text-muted-foreground">Estimated withdrawal / month</div>
                  <div className="mt-1 text-lg font-semibold">{formatCurrency(result.readiness_metrics.estimated_monthly_withdrawal_amount)}</div>
                </div>
                <div className="rounded-2xl border border-border bg-background p-4 text-sm">
                  <div className="text-muted-foreground">Years portfolio may last</div>
                  <div className="mt-1 text-lg font-semibold">{result.readiness_metrics.years_portfolio_is_projected_to_last.toFixed(1)} years</div>
                </div>
                <div className="rounded-2xl border border-border bg-background p-4 text-sm">
                  <div className="text-muted-foreground">Probability of success</div>
                  <div className="mt-1 text-lg font-semibold">{formatPercent(result.readiness_metrics.probability_of_retirement_success)}</div>
                </div>
                <div className="rounded-2xl border border-border bg-background p-4 text-sm">
                  <div className="text-muted-foreground">Downside retirement outcome</div>
                  <div className="mt-1 text-lg font-semibold">{formatCompactCurrency(result.readiness_metrics.downside_retirement_outcome)}</div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                Run the retirement guide to see projected retirement savings, withdrawal needs, and portfolio durability.
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-foreground">5. Stress test outcomes</h2>
          <p className="text-sm text-muted-foreground">This is where sequence-of-returns risk and pre-retirement shocks become visible.</p>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          {result ? (
            <SimulationProbabilityGauge
              probability={result.simulation_metrics.probability_of_retirement_success}
              threshold={form.target_success_probability}
            />
          ) : (
            <Card className="rounded-3xl border-border bg-card/90">
              <CardHeader>
                <CardTitle className="text-xl">Retirement confidence</CardTitle>
                <CardDescription>This will show the retirement success probability against your chosen threshold.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                  Run the retirement guide to see the confidence gauge.
                </div>
              </CardContent>
            </Card>
          )}

          <Card className="rounded-3xl border-border bg-card/90">
            <CardHeader>
              <CardTitle className="text-xl">Outcome ranges</CardTitle>
              <CardDescription>How the plan looks at retirement and later in weaker versus stronger paths.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Retirement balance downside</div>
                <div className="mt-2 text-lg font-semibold">{result ? formatCompactCurrency(result.simulation_metrics.downside_retirement_balance) : "--"}</div>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Retirement balance median</div>
                <div className="mt-2 text-lg font-semibold">{result ? formatCompactCurrency(result.simulation_metrics.median_retirement_balance) : "--"}</div>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Ending balance downside</div>
                <div className="mt-2 text-lg font-semibold">{result ? formatCompactCurrency(result.simulation_metrics.downside_ending_balance) : "--"}</div>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Weakest stress case</div>
                <div className="mt-2 text-lg font-semibold">{result?.simulation_metrics.weakest_stress_case ?? "--"}</div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Stress comparison</CardTitle>
            <CardDescription>See whether the current retirement date still works when markets or income go against you near retirement.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {result ? <SimulationScenarioComparisonChart scenarios={stressChartData} /> : <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">Run the retirement guide to compare stress cases.</div>}
            <p className="text-sm text-muted-foreground">
              If one stress case is dramatically weaker than the base case, that is usually the real retirement risk to solve first.
            </p>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-foreground">6. Recommendations and alternatives</h2>
          <p className="text-sm text-muted-foreground">Concrete changes and alternative plan shapes so you can decide what to do next.</p>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
          <Card className="rounded-3xl border-border bg-card/90">
            <CardHeader>
              <CardTitle className="text-xl">What should I do?</CardTitle>
              <CardDescription>Targeted actions based on the retirement simulation, not generic rules of thumb.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {result?.recommendations.length ? (
                result.recommendations.map((item) => (
                  <div key={item.label} className="rounded-2xl border border-border bg-background p-4">
                    <div className="font-medium text-foreground">{item.label}</div>
                    <p className="mt-2 text-sm text-muted-foreground">{item.detail}</p>
                  </div>
                ))
              ) : (
                <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                  Run the retirement guide to see the strongest next steps.
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-border bg-card/90">
            <CardHeader>
              <CardTitle className="text-xl">Interpretation</CardTitle>
              <CardDescription>Best-case, base-case, and downside-case retirement reading.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-foreground">{result?.risk_analysis.best_case_interpretation ?? "Run the retirement guide to generate this."}</div>
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-foreground">{result?.risk_analysis.base_case_interpretation ?? "Run the retirement guide to generate this."}</div>
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-foreground">{result?.risk_analysis.downside_case_interpretation ?? "Run the retirement guide to generate this."}</div>
              </CardContent>
          </Card>
        </div>

        <DecisionNextActions
          source="retirement_guide"
          summary={result ? `${result.summary.headline} ${result.summary.detail}` : "Retirement guide recommendations"}
          recommendations={result?.recommendations.slice(0, 3) || []}
        />

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Current plan vs safer alternatives</CardTitle>
            <CardDescription>Compare the current plan with safer, balanced, and stretch versions side by side.</CardDescription>
          </CardHeader>
          <CardContent>
            {result?.alternative_plans.length ? (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-muted-foreground">
                      <th className="px-3 py-3 font-medium">Plan</th>
                      <th className="px-3 py-3 font-medium">Retirement age</th>
                      <th className="px-3 py-3 font-medium">Monthly savings</th>
                      <th className="px-3 py-3 font-medium">Monthly spending</th>
                      <th className="px-3 py-3 font-medium">Probability</th>
                      <th className="px-3 py-3 font-medium">Retirement balance</th>
                      <th className="px-3 py-3 font-medium">Verdict</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.alternative_plans.map((plan) => (
                      <tr key={plan.id} className="border-b border-border/70">
                        <td className="px-3 py-3 font-medium">{plan.label}</td>
                        <td className="px-3 py-3">{plan.retirement_age}</td>
                        <td className="px-3 py-3">{formatCurrency(plan.monthly_contribution)}</td>
                        <td className="px-3 py-3">{formatCurrency(plan.desired_spending_monthly)}</td>
                        <td className="px-3 py-3">{formatPercent(plan.probability_of_success)}</td>
                        <td className="px-3 py-3">{formatCompactCurrency(plan.projected_savings_at_retirement)}</td>
                        <td className="px-3 py-3 text-muted-foreground">{plan.verdict}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                Run the retirement guide to compare alternatives.
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
