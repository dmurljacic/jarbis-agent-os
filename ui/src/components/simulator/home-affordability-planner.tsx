"use client";

import { useMemo, useState } from "react";

import { FeedbackMessage } from "@/components/app/feedback-message";
import { DecisionNextActions } from "@/components/simulator/decision-next-actions";
import { FormattedNumberInput } from "@/components/simulator/formatted-number-input";
import { SimulationFanChart } from "@/components/simulator/simulation-fan-chart";
import { SimulationOutcomeHistogram } from "@/components/simulator/simulation-outcome-histogram";
import { SimulationProbabilityGauge } from "@/components/simulator/simulation-probability-gauge";
import { SimulationScenarioComparisonChart } from "@/components/simulator/simulation-scenario-comparison-chart";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch, jsonRequest } from "@/lib/api";
import {
  cloneHomeAffordabilityRequest,
  defaultHomeAffordabilityForm,
  formatCompactCurrency,
  formatCurrency,
  formatPercent,
  type HomeAffordabilityRequest,
  type HomeAffordabilityResponse,
} from "@/lib/simulation";
import type { ScenarioComparisonResult } from "@/lib/simulation-planner";

function parseOptionalNumber(value: string) {
  if (!value.trim()) {
    return null;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function setOptionalField<K extends keyof HomeAffordabilityRequest>(
  current: HomeAffordabilityRequest,
  key: K,
  rawValue: string,
) {
  return {
    ...current,
    [key]: parseOptionalNumber(rawValue),
  };
}

function verdictTone(verdict: HomeAffordabilityResponse["summary"]["verdict"]) {
  switch (verdict) {
    case "safe_to_buy_now":
      return "border-emerald-200 bg-emerald-50";
    case "affordable_but_tight":
      return "border-amber-200 bg-amber-50";
    case "borderline":
      return "border-orange-200 bg-orange-50";
    default:
      return "border-rose-200 bg-rose-50";
  }
}

function toStressChartData(response: HomeAffordabilityResponse): ScenarioComparisonResult[] {
  return response.simulation_metrics.stress_test_results.map((item) => ({
    id: item.id,
    name: item.name,
    description: item.description,
    inputs: response.core_simulation.inputs,
    summary: {
      final_p10: item.downside_case_ending_liquid_balance,
      final_p50: item.median_ending_liquid_balance,
      final_p90: item.upside_case_ending_liquid_balance,
      overall_probability_hit_target: item.probability_hitting_long_term_goal,
      shortfall_probability: response.core_simulation.summary.shortfall_probability,
      probability_breaching_reserve_floor: 1 - item.probability_preserving_reserve,
    },
  }));
}

export function HomeAffordabilityPlanner() {
  const [form, setForm] = useState<HomeAffordabilityRequest>(defaultHomeAffordabilityForm);
  const [downPaymentMode, setDownPaymentMode] = useState<"percent" | "amount">("percent");
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<HomeAffordabilityResponse | null>(null);

  const stressChartData = useMemo(() => (result ? toStressChartData(result) : []), [result]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      const payload =
        downPaymentMode === "percent"
          ? { ...form, down_payment_amount: null }
          : { ...form, down_payment_percent: null };
      const response = await apiFetch<HomeAffordabilityResponse>(
        "/api/simulate/home-affordability",
        jsonRequest(payload, { method: "POST" }),
      );
      setResult(response);
    } catch (submitError) {
      setResult(null);
      setError(submitError instanceof Error ? submitError.message : "Could not evaluate the home purchase.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-8">
      <section>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Home affordability</CardTitle>
            <CardDescription>
              Turn a house purchase into a real decision analysis: monthly cost, cash needed up front, reserve safety,
              stress outcomes, and what change would make the deal safer.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="space-y-8" onSubmit={handleSubmit}>
              <section className="space-y-4">
                <div>
                  <div className="text-lg font-semibold text-foreground">1. Home price and down payment</div>
                  <p className="text-sm text-muted-foreground">Start with the purchase itself and how much cash you want to put down.</p>
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Home price</span>
                    <FormattedNumberInput
                      value={form.home_price}
                      onValueChange={(value) => setForm((current) => ({ ...current, home_price: value }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Down payment input</span>
                    <select
                      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                      value={downPaymentMode}
                      onChange={(event) => setDownPaymentMode(event.target.value as "percent" | "amount")}
                    >
                      <option value="percent">Use percent</option>
                      <option value="amount">Use amount</option>
                    </select>
                  </label>
                  {downPaymentMode === "percent" ? (
                    <label className="space-y-2 text-sm">
                      <span className="font-medium">Down payment %</span>
                      <Input
                        type="number"
                        step="0.01"
                        value={form.down_payment_percent ?? ""}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            down_payment_percent: parseOptionalNumber(event.target.value),
                          }))
                        }
                      />
                    </label>
                  ) : (
                    <label className="space-y-2 text-sm">
                      <span className="font-medium">Down payment amount</span>
                      <Input
                        type="number"
                        step="1000"
                        value={form.down_payment_amount ?? ""}
                        onChange={(event) =>
                          setForm((current) => ({
                            ...current,
                            down_payment_amount: parseOptionalNumber(event.target.value),
                          }))
                        }
                      />
                    </label>
                  )}
                </div>
              </section>

              <section className="space-y-4">
                <div>
                  <div className="text-lg font-semibold text-foreground">2. Income, debts, and cash</div>
                  <p className="text-sm text-muted-foreground">This is the cash and income cushion that determines whether the purchase is actually resilient.</p>
                </div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Household gross monthly income</span>
                    <FormattedNumberInput
                      value={form.household_gross_monthly_income}
                      onValueChange={(value) => setForm((current) => ({ ...current, household_gross_monthly_income: value }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Existing monthly debt payments</span>
                    <FormattedNumberInput
                      value={form.existing_monthly_debt_payments}
                      onValueChange={(value) => setForm((current) => ({ ...current, existing_monthly_debt_payments: value }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Current liquid savings</span>
                    <FormattedNumberInput
                      value={form.current_liquid_savings}
                      onValueChange={(value) => setForm((current) => ({ ...current, current_liquid_savings: value }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Emergency fund target floor</span>
                    <FormattedNumberInput
                      value={form.emergency_fund_target_floor}
                      onValueChange={(value) => setForm((current) => ({ ...current, emergency_fund_target_floor: value }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Partner contribution</span>
                    <FormattedNumberInput
                      value={form.partner_monthly_contribution}
                      onValueChange={(value) => setForm((current) => ({ ...current, partner_monthly_contribution: value }))}
                    />
                  </label>
                </div>
              </section>

              <section className="space-y-4">
                <div>
                  <div className="text-lg font-semibold text-foreground">3. Housing cost assumptions</div>
                  <p className="text-sm text-muted-foreground">Leave fields blank if you want Jarbis to fill in sensible estimates and label them clearly.</p>
                </div>
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Mortgage interest rate</span>
                    <Input
                      type="number"
                      step="0.0001"
                      value={String(form.mortgage_interest_rate)}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, mortgage_interest_rate: Number(event.target.value) || 0 }))
                      }
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Loan term (years)</span>
                    <Input
                      type="number"
                      step="1"
                      value={String(form.loan_term_years)}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, loan_term_years: Math.max(1, Number(event.target.value) || 30) }))
                      }
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Property tax / year</span>
                    <Input
                      type="number"
                      step="100"
                      placeholder="Estimated if blank"
                      value={form.property_tax_annual ?? ""}
                      onChange={(event) => setForm((current) => setOptionalField(current, "property_tax_annual", event.target.value))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Insurance / year</span>
                    <Input
                      type="number"
                      step="100"
                      placeholder="Estimated if blank"
                      value={form.homeowners_insurance_annual ?? ""}
                      onChange={(event) =>
                        setForm((current) => setOptionalField(current, "homeowners_insurance_annual", event.target.value))
                      }
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">HOA / month</span>
                    <FormattedNumberInput
                      value={form.monthly_hoa}
                      onValueChange={(value) => setForm((current) => ({ ...current, monthly_hoa: value }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Maintenance reserve / month</span>
                    <Input
                      type="number"
                      step="50"
                      placeholder="Estimated if blank"
                      value={form.monthly_maintenance_reserve ?? ""}
                      onChange={(event) =>
                        setForm((current) => setOptionalField(current, "monthly_maintenance_reserve", event.target.value))
                      }
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Closing costs</span>
                    <Input
                      type="number"
                      step="1000"
                      placeholder="Estimated if blank"
                      value={form.closing_costs ?? ""}
                      onChange={(event) => setForm((current) => setOptionalField(current, "closing_costs", event.target.value))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Moving / furnishing</span>
                    <FormattedNumberInput
                      value={form.moving_furnishing_costs}
                      onValueChange={(value) => setForm((current) => ({ ...current, moving_furnishing_costs: value }))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Immediate repairs</span>
                    <FormattedNumberInput
                      value={form.immediate_repair_costs}
                      onValueChange={(value) => setForm((current) => ({ ...current, immediate_repair_costs: value }))}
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
                    <span className="font-medium">Expected income growth</span>
                    <Input
                      type="number"
                      step="0.001"
                      value={String(form.expected_income_growth)}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, expected_income_growth: Number(event.target.value) || 0 }))
                      }
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Non-housing living costs / month</span>
                    <Input
                      type="number"
                      step="100"
                      placeholder="Estimated if blank"
                      value={form.monthly_non_housing_living_costs ?? ""}
                      onChange={(event) =>
                        setForm((current) => setOptionalField(current, "monthly_non_housing_living_costs", event.target.value))
                      }
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Planning horizon (years)</span>
                    <Input
                      type="number"
                      step="1"
                      value={String(form.planning_horizon_years)}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, planning_horizon_years: Math.max(1, Number(event.target.value) || 10) }))
                      }
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Long-term liquid goal</span>
                    <Input
                      type="number"
                      step="1000"
                      placeholder="Defaults to rebuilding your liquid cushion"
                      value={form.long_term_goal_amount ?? ""}
                      onChange={(event) => setForm((current) => setOptionalField(current, "long_term_goal_amount", event.target.value))}
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Success threshold</span>
                    <Input
                      type="number"
                      step="0.01"
                      value={String(form.target_success_probability)}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, target_success_probability: Number(event.target.value) || 0.75 }))
                      }
                    />
                  </label>
                  <label className="space-y-2 text-sm">
                    <span className="font-medium">Market preset</span>
                    <select
                      className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                      value={form.preset}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, preset: event.target.value as HomeAffordabilityRequest["preset"] }))
                      }
                    >
                      <option value="conservative">Conservative</option>
                      <option value="balanced">Balanced</option>
                      <option value="growth">Growth</option>
                      <option value="aggressive">Aggressive</option>
                    </select>
                  </label>

                  <div className="md:col-span-2 xl:col-span-3 rounded-2xl border border-border bg-background p-4">
                    <div className="mb-3 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-medium">Future expense phases</div>
                        <div className="text-xs text-muted-foreground">Model childcare, tuition, or any temporary cost spike after buying the house.</div>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setForm((current) => ({
                            ...current,
                            optional_expense_phases: [
                              ...current.optional_expense_phases,
                              { start_year: 1, end_year: 2, monthly_amount: 1500, label: "Childcare" },
                            ],
                          }))
                        }
                      >
                        Add phase
                      </Button>
                    </div>
                    {form.optional_expense_phases.length ? (
                      <div className="space-y-3">
                        {form.optional_expense_phases.map((phase, index) => (
                          <div key={`${phase.label || "phase"}-${index}`} className="grid gap-3 rounded-2xl border border-border/80 bg-card/70 p-3 md:grid-cols-[1.2fr_0.7fr_0.7fr_0.8fr_auto]">
                            <Input
                              value={phase.label ?? ""}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  optional_expense_phases: current.optional_expense_phases.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, label: event.target.value } : item,
                                  ),
                                }))
                              }
                            />
                            <Input
                              type="number"
                              step="1"
                              value={String(phase.start_year)}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  optional_expense_phases: current.optional_expense_phases.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, start_year: Math.max(1, Number(event.target.value) || 1) } : item,
                                  ),
                                }))
                              }
                            />
                            <Input
                              type="number"
                              step="1"
                              value={String(phase.end_year)}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  optional_expense_phases: current.optional_expense_phases.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, end_year: Math.max(1, Number(event.target.value) || 1) } : item,
                                  ),
                                }))
                              }
                            />
                            <Input
                              type="number"
                              step="100"
                              value={String(phase.monthly_amount)}
                              onChange={(event) =>
                                setForm((current) => ({
                                  ...current,
                                  optional_expense_phases: current.optional_expense_phases.map((item, itemIndex) =>
                                    itemIndex === index ? { ...item, monthly_amount: Math.max(0, Number(event.target.value) || 0) } : item,
                                  ),
                                }))
                              }
                            />
                            <Button
                              type="button"
                              variant="ghost"
                              onClick={() =>
                                setForm((current) => ({
                                  ...current,
                                  optional_expense_phases: current.optional_expense_phases.filter((_, itemIndex) => itemIndex !== index),
                                }))
                              }
                            >
                              Remove
                            </Button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-2xl border border-dashed border-border px-4 py-6 text-sm text-muted-foreground">
                        No future expense phases added yet.
                      </div>
                    )}
                  </div>
                </div>
              </details>

              <div className="flex flex-wrap gap-3">
                <Button type="submit" disabled={loading}>
                  {loading ? "Evaluating..." : "Can I buy this house?"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setForm(cloneHomeAffordabilityRequest(defaultHomeAffordabilityForm));
                    setDownPaymentMode("percent");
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
            <CardTitle className="text-xl">4. Quick verdict</CardTitle>
            <CardDescription>Plain-English answer to whether the purchase works now, how tight it is, and what change would make it safer.</CardDescription>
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
                    <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">First likely failure point</div>
                    <p className="mt-2 text-sm text-foreground">{result.risk_analysis.first_likely_failure_point}</p>
                  </div>
                </div>
                {result.estimated_inputs.length ? (
                  <div className="flex flex-wrap gap-2">
                    {result.estimated_inputs.map((item) => (
                      <span key={item} className="rounded-full border border-border bg-background px-3 py-1 text-xs text-muted-foreground">
                        Estimated: {item}
                      </span>
                    ))}
                  </div>
                ) : null}
              </>
            ) : (
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                Enter a house purchase scenario and Jarbis will tell you whether it looks safe, merely tight, or too risky right now.
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Monthly housing cost</CardTitle></CardHeader>
          <CardContent>
            <div className="text-3xl font-semibold">
              {result ? formatCurrency(result.affordability_metrics.monthly_total_housing_cost) : "--"}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">All-in PITI, HOA, and maintenance reserve.</p>
          </CardContent>
        </Card>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Cash needed up front</CardTitle></CardHeader>
          <CardContent>
            <div className="text-3xl font-semibold">
              {result ? formatCompactCurrency(result.affordability_metrics.cash_required_to_close) : "--"}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">Down payment plus closing, moving, and immediate repair cash.</p>
          </CardContent>
        </Card>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Post-close reserve</CardTitle></CardHeader>
          <CardContent>
            <div className="text-3xl font-semibold">
              {result ? formatCompactCurrency(result.affordability_metrics.post_close_cash_remaining) : "--"}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">The liquid cash left after closing.</p>
          </CardContent>
        </Card>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader className="pb-2"><CardTitle className="text-sm">Reserve protection</CardTitle></CardHeader>
          <CardContent>
            <div className="text-3xl font-semibold">
              {result ? formatPercent(result.simulation_metrics.probability_preserving_emergency_reserve) : "--"}
            </div>
            <p className="mt-2 text-sm text-muted-foreground">Chance of preserving the emergency reserve floor after buying.</p>
          </CardContent>
        </Card>
      </section>

      <section>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">5. Monthly payment and cash-to-close summary</CardTitle>
            <CardDescription>See the mortgage math and the upfront cash picture before the stress testing starts.</CardDescription>
          </CardHeader>
          <CardContent>
            {result ? (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                <div className="rounded-2xl border border-border bg-background p-4 text-sm">
                  <div className="text-muted-foreground">Loan amount</div>
                  <div className="mt-1 text-lg font-semibold">{formatCurrency(result.affordability_metrics.loan_amount)}</div>
                </div>
                <div className="rounded-2xl border border-border bg-background p-4 text-sm">
                  <div className="text-muted-foreground">Principal + interest</div>
                  <div className="mt-1 text-lg font-semibold">{formatCurrency(result.affordability_metrics.monthly_principal_and_interest)}</div>
                </div>
                <div className="rounded-2xl border border-border bg-background p-4 text-sm">
                  <div className="text-muted-foreground">Front-end ratio</div>
                  <div className="mt-1 text-lg font-semibold">{formatPercent(result.affordability_metrics.front_end_housing_ratio)}</div>
                </div>
                <div className="rounded-2xl border border-border bg-background p-4 text-sm">
                  <div className="text-muted-foreground">Back-end DTI</div>
                  <div className="mt-1 text-lg font-semibold">{formatPercent(result.affordability_metrics.back_end_debt_to_income_ratio)}</div>
                </div>
                <div className="rounded-2xl border border-border bg-background p-4 text-sm">
                  <div className="text-muted-foreground">Reserve months after close</div>
                  <div className="mt-1 text-lg font-semibold">{result.affordability_metrics.reserve_months_remaining.toFixed(1)} months</div>
                </div>
                <div className="rounded-2xl border border-border bg-background p-4 text-sm">
                  <div className="text-muted-foreground">Monthly cashflow after purchase</div>
                  <div className="mt-1 text-lg font-semibold">{formatCurrency(result.affordability_metrics.monthly_cashflow_after_purchase)}</div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                Run an evaluation to see loan amount, monthly payment, debt ratios, and reserve months after closing.
              </div>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-foreground">6. Stress test and Monte Carlo outcomes</h2>
          <p className="text-sm text-muted-foreground">This is the part that answers whether the purchase is still okay when the path gets ugly early.</p>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          {result ? (
            <SimulationProbabilityGauge
              probability={result.simulation_metrics.probability_hitting_long_term_goal}
              threshold={form.target_success_probability}
            />
          ) : (
            <Card className="rounded-3xl border-border bg-card/90">
              <CardHeader>
                <CardTitle className="text-xl">Goal probability</CardTitle>
                <CardDescription>This will show how resilient the post-purchase plan looks against your chosen threshold.</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                  Run the housing evaluation to see the probability gauge.
                </div>
              </CardContent>
            </Card>
          )}
          <Card className="rounded-3xl border-border bg-card/90">
            <CardHeader>
              <CardTitle className="text-xl">Monte Carlo summary</CardTitle>
              <CardDescription>Use these to judge whether the deal is safe, merely workable, or too brittle.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 md:grid-cols-2">
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Downside ending cash</div>
                <div className="mt-2 text-lg font-semibold">{result ? formatCompactCurrency(result.simulation_metrics.downside_case_ending_liquid_balance) : "--"}</div>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Median ending cash</div>
                <div className="mt-2 text-lg font-semibold">{result ? formatCompactCurrency(result.simulation_metrics.median_ending_liquid_balance) : "--"}</div>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Shortfall probability</div>
                <div className="mt-2 text-lg font-semibold">{result ? formatPercent(result.simulation_metrics.shortfall_probability) : "--"}</div>
              </div>
              <div className="rounded-2xl border border-border bg-background p-4">
                <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Weakest stress case</div>
                <div className="mt-2 text-lg font-semibold">{result?.simulation_metrics.weakest_stress_case ?? "--"}</div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 xl:grid-cols-2">
          <Card className="rounded-3xl border-border bg-card/90">
            <CardHeader>
              <CardTitle className="text-xl">Projection fan chart</CardTitle>
              <CardDescription>How post-close liquid savings can spread over time.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {result ? <SimulationFanChart result={result.core_simulation} /> : <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">Run the housing evaluation to show the liquidity range over time.</div>}
              <p className="text-sm text-muted-foreground">The center band is the more common range. The outer band shows how fast a bad sequence can widen outcomes after you close.</p>
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-border bg-card/90">
            <CardHeader>
              <CardTitle className="text-xl">Ending outcome histogram</CardTitle>
              <CardDescription>Where liquid savings most often land by the end of the planning horizon.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {result ? <SimulationOutcomeHistogram result={result.core_simulation} /> : <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">Run the housing evaluation to see the range of ending outcomes.</div>}
              <p className="text-sm text-muted-foreground">This shows whether the post-purchase plan still has room to recover or whether too many paths bunch up near the bottom.</p>
            </CardContent>
          </Card>
        </div>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Stress comparison</CardTitle>
            <CardDescription>Compare the current purchase against early recession, clustered downturn, job loss, and combined-shock cases.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {result ? <SimulationScenarioComparisonChart scenarios={stressChartData} /> : <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">Run the housing evaluation to compare stress cases.</div>}
            <p className="text-sm text-muted-foreground">If one scenario collapses much faster than the base case, that is usually the real affordability risk hiding under the monthly payment.</p>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-6">
        <div>
          <h2 className="text-xl font-semibold text-foreground">7. Recommendations and safer alternatives</h2>
          <p className="text-sm text-muted-foreground">Concrete next steps for making the purchase safer, plus a quick comparison of safer, balanced, and stretch versions.</p>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
          <Card className="rounded-3xl border-border bg-card/90">
            <CardHeader>
              <CardTitle className="text-xl">What should I change?</CardTitle>
              <CardDescription>Actionable recommendations instead of just a yes/no answer.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {result?.recommendations.length ? (
                result.recommendations.slice(0, 4).map((item) => (
                  <div key={item.label} className="rounded-2xl border border-border bg-background p-4">
                    <div className="font-medium text-foreground">{item.label}</div>
                    <p className="mt-2 text-sm text-muted-foreground">{item.detail}</p>
                  </div>
                ))
              ) : (
                <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                  Run the housing evaluation to see the strongest ways to make the purchase safer.
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="rounded-3xl border-border bg-card/90">
            <CardHeader>
              <CardTitle className="text-xl">Interpretation</CardTitle>
              <CardDescription>Best-case, base-case, and downside-case reading in normal language.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-foreground">{result?.risk_analysis.best_case_interpretation ?? "Run the housing evaluation to generate this."}</div>
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-foreground">{result?.risk_analysis.base_case_interpretation ?? "Run the housing evaluation to generate this."}</div>
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-foreground">{result?.risk_analysis.downside_case_interpretation ?? "Run the housing evaluation to generate this."}</div>
              </CardContent>
          </Card>
        </div>

        <DecisionNextActions
          source="home_affordability"
          summary={result ? `${result.summary.headline} ${result.summary.detail}` : "Home affordability recommendations"}
          recommendations={result?.recommendations.slice(0, 3) || []}
        />

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Current plan vs safer alternatives</CardTitle>
            <CardDescription>See the safest, balanced, and stretch versions side by side before deciding what to change.</CardDescription>
          </CardHeader>
          <CardContent>
            {result?.alternative_plans.length ? (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-muted-foreground">
                      <th className="px-3 py-3 font-medium">Plan</th>
                      <th className="px-3 py-3 font-medium">Home price</th>
                      <th className="px-3 py-3 font-medium">Monthly cost</th>
                      <th className="px-3 py-3 font-medium">Cash to close</th>
                      <th className="px-3 py-3 font-medium">Post-close reserve</th>
                      <th className="px-3 py-3 font-medium">Reserve safety</th>
                      <th className="px-3 py-3 font-medium">Verdict</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.alternative_plans.map((plan) => (
                      <tr key={plan.id} className="border-b border-border/70">
                        <td className="px-3 py-3 font-medium">{plan.label}</td>
                        <td className="px-3 py-3">{formatCompactCurrency(plan.home_price)}</td>
                        <td className="px-3 py-3">{formatCurrency(plan.monthly_total_housing_cost)}</td>
                        <td className="px-3 py-3">{formatCompactCurrency(plan.cash_required_to_close)}</td>
                        <td className="px-3 py-3">{formatCompactCurrency(plan.post_close_cash_remaining)}</td>
                        <td className="px-3 py-3">{formatPercent(plan.probability_preserving_reserve)}</td>
                        <td className="px-3 py-3 text-muted-foreground">{plan.verdict}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                Run the housing evaluation to compare safer alternatives.
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
