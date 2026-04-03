"use client";

import { useEffect, useState } from "react";

import { FormattedNumberInput } from "@/components/simulator/formatted-number-input";
import { FeedbackMessage } from "@/components/app/feedback-message";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch, jsonRequest } from "@/lib/api";
import {
  applyAutoPlanCandidateToSimulationInputs,
  buildAutoPlanRequestFromSimulationInputs,
  createSavedScenarioFromAutoPlanCandidate,
  type AutoPlanCandidate,
  type AutoPlanRequest,
  type AutoPlanResponse,
} from "@/lib/auto-plan";
import {
  formatContributionGrowth,
  formatCurrency,
  formatPercent,
  simulationPresetDescriptions,
  simulationPresetLabels,
  type SimulationInputs,
} from "@/lib/simulation";
import type { SavedSimulationScenario } from "@/lib/simulation-planner";


function toNumber(value: string, fallback = 0) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function emptyShock() {
  return {
    year: 1,
    amount: 10000,
    probability: 1,
    label: "",
  };
}

function statusStyles(status: AutoPlanResponse["feasibility_assessment"]["status"]) {
  switch (status) {
    case "strong":
      return "border-emerald-200 bg-emerald-50 text-emerald-900";
    case "workable":
      return "border-blue-200 bg-blue-50 text-blue-900";
    case "stretched":
      return "border-amber-200 bg-amber-50 text-amber-900";
    default:
      return "border-rose-200 bg-rose-50 text-rose-900";
  }
}

export function AutoPlanPanel({
  currentSimulationInputs,
  onApplyPlan,
  onSaveScenario,
}: {
  currentSimulationInputs: SimulationInputs;
  onApplyPlan: (inputs: SimulationInputs) => void;
  onSaveScenario: (scenario: SavedSimulationScenario) => void;
}) {
  const [form, setForm] = useState<AutoPlanRequest>(() => buildAutoPlanRequestFromSimulationInputs(currentSimulationInputs));
  const [result, setResult] = useState<AutoPlanResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setForm((current) => ({
      ...current,
      current_savings: currentSimulationInputs.current_savings,
      monthly_contribution: currentSimulationInputs.monthly_contribution,
      annual_income: currentSimulationInputs.annual_income,
      target_amount: currentSimulationInputs.target_amount,
      target_years: currentSimulationInputs.years,
      risk_preference: currentSimulationInputs.preset,
      inflation_adjust_target: currentSimulationInputs.inflation_adjust_target,
      annual_contribution_growth: currentSimulationInputs.annual_contribution_growth,
      one_time_shocks: currentSimulationInputs.one_time_shocks.map((shock) => ({ ...shock })),
      seed: currentSimulationInputs.seed,
    }));
  }, [currentSimulationInputs]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setNotice("");

    try {
      const response = await apiFetch<AutoPlanResponse>("/api/auto-plan", jsonRequest(form, { method: "POST" }));
      setResult(response);
    } catch (submitError) {
      setResult(null);
      setError(submitError instanceof Error ? submitError.message : "Could not build an automatic plan.");
    } finally {
      setLoading(false);
    }
  }

  function useManualInputs() {
    setForm(buildAutoPlanRequestFromSimulationInputs(currentSimulationInputs));
    setNotice("Loaded the current manual simulator inputs into Auto-Plan.");
  }

  function applyCandidate(candidate: AutoPlanCandidate) {
    onApplyPlan(applyAutoPlanCandidateToSimulationInputs(currentSimulationInputs, form, candidate));
    setNotice(`Applied ${candidate.label.toLowerCase()} back to the manual simulator.`);
  }

  function saveCandidate(candidate: AutoPlanCandidate) {
    onSaveScenario(createSavedScenarioFromAutoPlanCandidate(candidate, 0));
    setNotice(`Saved ${candidate.label.toLowerCase()} as a scenario.`);
  }

  return (
    <div className="space-y-6">
      <section className="grid gap-6 xl:grid-cols-[0.96fr_1.04fr]">
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Auto-Plan</CardTitle>
            <CardDescription>
              Tell Jarbis what you want to achieve and let it build the strongest plan it can find.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4 md:grid-cols-2" onSubmit={handleSubmit}>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Current savings</span>
                <FormattedNumberInput
                  value={form.current_savings}
                  onValueChange={(value) => setForm((current) => ({ ...current, current_savings: value }))}
                />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Monthly contribution</span>
                <FormattedNumberInput
                  value={form.monthly_contribution}
                  onValueChange={(value) => setForm((current) => ({ ...current, monthly_contribution: value }))}
                />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Annual income</span>
                <FormattedNumberInput
                  value={form.annual_income ?? 0}
                  onValueChange={(value) => setForm((current) => ({ ...current, annual_income: value }))}
                />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Target amount</span>
                <FormattedNumberInput
                  value={form.target_amount}
                  onValueChange={(value) => setForm((current) => ({ ...current, target_amount: value }))}
                />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Target years</span>
                <FormattedNumberInput
                  value={form.target_years}
                  min={1}
                  onValueChange={(value) => setForm((current) => ({ ...current, target_years: Math.max(1, value) }))}
                />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Desired probability</span>
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={form.desired_probability}
                  onChange={(event) => setForm((current) => ({ ...current, desired_probability: Number(event.target.value) }))}
                >
                  <option value={0.5}>50%</option>
                  <option value={0.7}>70%</option>
                  <option value={0.8}>80%</option>
                  <option value={0.9}>90%</option>
                </select>
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Risk preference</span>
                <select
                  className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                  value={form.risk_preference}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      risk_preference: event.target.value as AutoPlanRequest["risk_preference"],
                    }))
                  }
                >
                  <option value="conservative">{simulationPresetLabels.conservative}</option>
                  <option value="balanced">{simulationPresetLabels.balanced}</option>
                  <option value="growth">{simulationPresetLabels.growth}</option>
                  <option value="aggressive">{simulationPresetLabels.aggressive}</option>
                </select>
                <p className="text-xs text-muted-foreground">{simulationPresetDescriptions[form.risk_preference]}</p>
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Annual contribution growth</span>
                <Input
                  type="number"
                  step="0.1"
                  value={(form.annual_contribution_growth * 100).toString()}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      annual_contribution_growth: toNumber(event.target.value) / 100,
                    }))
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Current setting: {formatContributionGrowth(form.annual_contribution_growth)}
                </p>
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Max affordable monthly contribution</span>
                <FormattedNumberInput
                  value={form.max_affordable_monthly_contribution ?? 0}
                  onValueChange={(value) =>
                    setForm((current) => ({ ...current, max_affordable_monthly_contribution: value }))
                  }
                />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Minimum acceptable target year</span>
                <FormattedNumberInput
                  value={form.minimum_acceptable_target_year ?? 1}
                  min={1}
                  onValueChange={(value) =>
                    setForm((current) => ({ ...current, minimum_acceptable_target_year: Math.max(1, value) }))
                  }
                />
              </label>
              <label className="space-y-2 text-sm">
                <span className="font-medium">Maximum acceptable target year</span>
                <FormattedNumberInput
                  value={form.maximum_acceptable_target_year ?? form.target_years}
                  min={1}
                  onValueChange={(value) =>
                    setForm((current) => ({ ...current, maximum_acceptable_target_year: Math.max(1, value) }))
                  }
                />
              </label>

              <label className="md:col-span-2 flex items-center gap-3 rounded-2xl border border-border bg-background px-4 py-3 text-sm">
                <input
                  type="checkbox"
                  checked={form.inflation_adjust_target}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      inflation_adjust_target: event.target.checked,
                    }))
                  }
                />
                <span>Inflation-adjust the target</span>
              </label>

              <div className="md:col-span-2 space-y-3 rounded-2xl border border-border bg-background p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium">Optional one-time events</div>
                    <div className="text-xs text-muted-foreground">Add deposits or withdrawals that Auto-Plan should respect.</div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setForm((current) => ({
                          ...current,
                          one_time_shocks: [...current.one_time_shocks, emptyShock()],
                        }))
                      }
                    >
                      Add event
                    </Button>
                    <Button type="button" variant="ghost" size="sm" onClick={useManualInputs}>
                      Use manual inputs
                    </Button>
                  </div>
                </div>

                {form.one_time_shocks.length ? (
                  <div className="space-y-3">
                    {form.one_time_shocks.map((shock, index) => (
                      <div
                        key={`${shock.label || "event"}-${index}`}
                        className="grid gap-3 rounded-2xl border border-border/80 bg-card/70 p-3 md:grid-cols-[1.3fr_0.7fr_0.8fr_auto]"
                      >
                        <Input
                          value={shock.label ?? ""}
                          placeholder="Label"
                          onChange={(event) =>
                            setForm((current) => ({
                              ...current,
                              one_time_shocks: current.one_time_shocks.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, label: event.target.value } : item,
                              ),
                            }))
                          }
                        />
                        <FormattedNumberInput
                          value={shock.year}
                          min={1}
                          onValueChange={(value) =>
                            setForm((current) => ({
                              ...current,
                              one_time_shocks: current.one_time_shocks.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, year: Math.max(1, value) } : item,
                              ),
                            }))
                          }
                        />
                        <FormattedNumberInput
                          value={shock.amount}
                          allowNegative
                          onValueChange={(value) =>
                            setForm((current) => ({
                              ...current,
                              one_time_shocks: current.one_time_shocks.map((item, itemIndex) =>
                                itemIndex === index ? { ...item, amount: value } : item,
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
                              one_time_shocks: current.one_time_shocks.filter((_, itemIndex) => itemIndex !== index),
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
                    No optional events added.
                  </div>
                )}
              </div>

              <div className="md:col-span-2 flex flex-wrap gap-3 pt-2">
                <Button type="submit" disabled={loading}>
                  {loading ? "Building plan..." : "Build my plan"}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setForm(buildAutoPlanRequestFromSimulationInputs(currentSimulationInputs));
                    setResult(null);
                    setError("");
                    setNotice("");
                  }}
                >
                  Reset to manual inputs
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Recommended plan</CardTitle>
            <CardDescription>
              Jarbis will evaluate multiple paths, score them, and recommend the strongest fit for your stated goal.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {error ? <FeedbackMessage tone="error" message={error} /> : null}
            {notice ? <FeedbackMessage tone="success" message={notice} /> : null}
            {!result && !loading ? (
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                Build an Auto-Plan to get a recommendation, alternatives, and a feasibility assessment.
              </div>
            ) : null}
            {loading ? (
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                Jarbis is evaluating candidate plans and selecting the strongest fit.
              </div>
            ) : null}
            {result ? (
              <>
                <div className={`rounded-2xl border px-4 py-3 text-sm ${statusStyles(result.feasibility_assessment.status)}`}>
                  <span className="font-medium capitalize">{result.feasibility_assessment.status}</span>
                  <span className="ml-2">{result.feasibility_assessment.summary}</span>
                </div>

                <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Primary recommendation</div>
                      <div className="mt-2 text-xl font-semibold">{result.recommended_plan.label}</div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button type="button" size="sm" onClick={() => applyCandidate(result.recommended_plan)}>
                        Apply to simulator
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => saveCandidate(result.recommended_plan)}>
                        Save as scenario
                      </Button>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    <div className="rounded-2xl border border-border bg-background p-4">
                      <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Preset</div>
                      <div className="mt-2 text-lg font-semibold">{simulationPresetLabels[result.recommended_plan.preset]}</div>
                    </div>
                    <div className="rounded-2xl border border-border bg-background p-4">
                      <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Monthly contribution</div>
                      <div className="mt-2 text-lg font-semibold">{formatCurrency(result.recommended_plan.monthly_contribution)}</div>
                    </div>
                    <div className="rounded-2xl border border-border bg-background p-4">
                      <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Timeline</div>
                      <div className="mt-2 text-lg font-semibold">{result.recommended_plan.years} years</div>
                    </div>
                    <div className="rounded-2xl border border-border bg-background p-4">
                      <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Projected probability</div>
                      <div className="mt-2 text-lg font-semibold">{formatPercent(result.recommended_plan.projected_probability)}</div>
                    </div>
                    <div className="rounded-2xl border border-border bg-background p-4">
                      <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Final P50</div>
                      <div className="mt-2 text-lg font-semibold">{formatCurrency(result.recommended_plan.final_p50)}</div>
                    </div>
                    <div className="rounded-2xl border border-border bg-background p-4">
                      <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Final P90</div>
                      <div className="mt-2 text-lg font-semibold">{formatCurrency(result.recommended_plan.final_p90)}</div>
                    </div>
                  </div>
                </div>

                <div className="grid gap-4">
                  <div className="rounded-2xl border border-border bg-background p-4">
                    <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Plan summary</div>
                    <p className="mt-2 text-sm text-foreground">{result.plan_summary}</p>
                  </div>
                  <div className="rounded-2xl border border-border bg-background p-4">
                    <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Why this plan?</div>
                    <p className="mt-2 text-sm text-foreground">{result.why_this_plan}</p>
                  </div>
                  <div className="rounded-2xl border border-border bg-background p-4">
                    <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Realistic target assessment</div>
                    <p className="mt-2 text-sm text-foreground">{result.realistic_target_assessment}</p>
                  </div>
                  <div className="rounded-2xl border border-border bg-background p-4">
                    <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Biggest lever</div>
                    <p className="mt-2 text-sm text-foreground">{result.biggest_lever}</p>
                  </div>
                  {result.closest_achievable_plan ? (
                    <div className="rounded-2xl border border-border bg-background p-4">
                      <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Closest achievable plan</div>
                      <p className="mt-2 text-sm text-foreground">{result.closest_achievable_plan.explanation}</p>
                    </div>
                  ) : null}
                  {result.warnings.length ? (
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
                      {result.warnings.join(" ")}
                    </div>
                  ) : null}
                </div>
              </>
            ) : null}
          </CardContent>
        </Card>
      </section>

      <section>
        <Card className="rounded-3xl border-border bg-card/90">
          <CardHeader>
            <CardTitle className="text-xl">Alternative paths</CardTitle>
            <CardDescription>
              Compare a few other ways to get closer to the same goal without losing the main recommendation.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {result?.alternative_plans.length ? (
              <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                {result.alternative_plans.map((candidate) => (
                  <div key={`${candidate.label}-${candidate.preset}-${candidate.years}`} className="rounded-2xl border border-border bg-background p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">{candidate.label}</div>
                        <div className="mt-1 text-lg font-semibold">{simulationPresetLabels[candidate.preset]}</div>
                      </div>
                      <div className="text-sm text-muted-foreground">{formatPercent(candidate.projected_probability)}</div>
                    </div>
                    <div className="mt-4 space-y-2 text-sm">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-muted-foreground">Contribution</span>
                        <span className="font-medium">{formatCurrency(candidate.monthly_contribution)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-muted-foreground">Timeline</span>
                        <span className="font-medium">{candidate.years} years</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-muted-foreground">Target</span>
                        <span className="font-medium">{formatCurrency(candidate.target_amount)}</span>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-muted-foreground">P50 / P90</span>
                        <span className="font-medium">
                          {formatCurrency(candidate.final_p50)} / {formatCurrency(candidate.final_p90)}
                        </span>
                      </div>
                    </div>
                    <p className="mt-4 text-sm text-muted-foreground">{candidate.explanation}</p>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button type="button" size="sm" onClick={() => applyCandidate(candidate)}>
                        Apply to simulator
                      </Button>
                      <Button type="button" size="sm" variant="outline" onClick={() => saveCandidate(candidate)}>
                        Save as scenario
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-border bg-background p-4 text-sm text-muted-foreground">
                Build a plan to see alternative paths.
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
