"use client";

import { formatCompactCurrency, formatPercent, type SimulationResponse } from "@/lib/simulation";

export function SimulationOutcomeHistogram({ result }: { result: SimulationResponse }) {
  const buckets = result.summary.ending_value_histogram;

  if (!buckets.length) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-background px-4 py-10 text-center text-sm text-muted-foreground">
        Run the simulation to show the ending outcome spread.
      </div>
    );
  }

  const maxProbability = Math.max(...buckets.map((bucket) => bucket.probability), 0.01);

  return (
    <div className="space-y-4 rounded-3xl border border-border bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <div>
          <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Ending outcomes</div>
          <div className="mt-1 text-lg font-semibold text-foreground">Where the plan could land</div>
        </div>
        <div className="text-xs text-muted-foreground">Higher bars mean more simulated paths ended in that range.</div>
      </div>

      <div className="grid gap-2">
        {buckets.map((bucket) => (
          <div key={`${bucket.start}-${bucket.end}`} className="grid gap-2 md:grid-cols-[1.1fr_1fr_auto] md:items-center">
            <div className="text-xs text-muted-foreground">
              {formatCompactCurrency(bucket.start)} to {formatCompactCurrency(bucket.end)}
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-blue-600"
                style={{ width: `${Math.max((bucket.probability / maxProbability) * 100, 4)}%` }}
              />
            </div>
            <div className="text-right text-xs font-medium text-foreground">{formatPercent(bucket.probability)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
