"use client";

import { formatCompactCurrency, formatPercent } from "@/lib/simulation";
import type { ScenarioComparisonResult } from "@/lib/simulation-planner";

export function SimulationScenarioComparisonChart({
  scenarios,
}: {
  scenarios: ScenarioComparisonResult[];
}) {
  if (!scenarios.length) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-background px-4 py-10 text-center text-sm text-muted-foreground">
        Run the comparison set to see how each scenario shifts the plan.
      </div>
    );
  }

  const bestProbability = Math.max(...scenarios.map((scenario) => scenario.summary.overall_probability_hit_target), 0.01);

  return (
    <div className="space-y-4 rounded-3xl border border-border bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <div>
          <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Scenario comparison</div>
          <div className="mt-1 text-lg font-semibold text-foreground">Safest version of the plan</div>
        </div>
        <div className="text-xs text-muted-foreground">Probability bars are scaled relative to the strongest scenario.</div>
      </div>

      <div className="space-y-3">
        {scenarios.map((scenario) => (
          <div key={scenario.id} className="rounded-2xl border border-border/80 bg-card/70 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-medium text-foreground">{scenario.name}</div>
                <div className="mt-1 text-xs text-muted-foreground">{scenario.description}</div>
              </div>
              <div className="text-sm font-semibold text-foreground">
                {formatPercent(scenario.summary.overall_probability_hit_target)}
              </div>
            </div>

            <div className="mt-3 h-3 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-blue-600"
                style={{
                  width: `${Math.max(
                    (scenario.summary.overall_probability_hit_target / bestProbability) * 100,
                    6,
                  )}%`,
                }}
              />
            </div>

            <div className="mt-4 grid gap-2 text-xs text-muted-foreground md:grid-cols-3">
              <div>P10: <span className="font-medium text-foreground">{formatCompactCurrency(scenario.summary.final_p10)}</span></div>
              <div>P50: <span className="font-medium text-foreground">{formatCompactCurrency(scenario.summary.final_p50)}</span></div>
              <div>P90: <span className="font-medium text-foreground">{formatCompactCurrency(scenario.summary.final_p90)}</span></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
