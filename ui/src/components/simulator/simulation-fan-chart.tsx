"use client";

import { formatCompactCurrency, type SimulationResponse } from "@/lib/simulation";

function buildBand(points: Array<{ x: number; low: number; high: number }>) {
  const top = points.map((point) => `${point.x},${point.high}`).join(" ");
  const bottom = [...points].reverse().map((point) => `${point.x},${point.low}`).join(" ");
  return `${top} ${bottom}`;
}

export function SimulationFanChart({ result }: { result: SimulationResponse }) {
  const rows = result.yearly_results;

  if (rows.length < 2) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-background px-4 py-10 text-center text-sm text-muted-foreground">
        Add more projection years to show a fan chart.
      </div>
    );
  }

  const width = 760;
  const height = 320;
  const padding = 44;
  const minValue = Math.min(result.inputs.current_savings, ...rows.map((row) => row.p10));
  const maxValue = Math.max(...rows.map((row) => row.p90), result.summary.target_amount_at_horizon_p50);
  const yRange = Math.max(maxValue - minValue, 1);
  const xStep = (width - padding * 2) / Math.max(rows.length - 1, 1);

  function xPosition(index: number) {
    return padding + index * xStep;
  }

  function yPosition(value: number) {
    return height - padding - ((value - minValue) / yRange) * (height - padding * 2);
  }

  const bandPoints = rows.map((row, index) => ({
    x: xPosition(index),
    p10: yPosition(row.p10),
    p25: yPosition(row.p25),
    p50: yPosition(row.p50),
    p75: yPosition(row.p75),
    p90: yPosition(row.p90),
  }));
  const medianLine = bandPoints.map((point) => `${point.x},${point.p50}`).join(" ");
  const wideBand = buildBand(bandPoints.map((point) => ({ x: point.x, low: point.p10, high: point.p90 })));
  const middleBand = buildBand(bandPoints.map((point) => ({ x: point.x, low: point.p25, high: point.p75 })));
  const tickValues = Array.from({ length: 4 }, (_, index) => minValue + ((maxValue - minValue) / 3) * index).reverse();

  return (
    <div className="space-y-4 rounded-3xl border border-border bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <div>
          <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Projection fan</div>
          <div className="mt-1 text-lg font-semibold text-foreground">
            Median end {formatCompactCurrency(result.summary.final_p50)}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
          <span>10-90% band</span>
          <span>25-75% band</span>
          <span>Median path</span>
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
        {tickValues.map((tick) => (
          <g key={tick}>
            <line
              x1={padding}
              y1={yPosition(tick)}
              x2={width - padding}
              y2={yPosition(tick)}
              stroke="#ddd6c8"
              strokeWidth="1"
              strokeDasharray="4 6"
            />
            <text x={padding - 8} y={yPosition(tick) + 4} textAnchor="end" fontSize="11" fill="#7b766d">
              {formatCompactCurrency(tick)}
            </text>
          </g>
        ))}

        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#d7cfbe" strokeWidth="1" />
        <line x1={padding} y1={padding} x2={padding} y2={height - padding} stroke="#d7cfbe" strokeWidth="1" />

        <polygon points={wideBand} fill="#93c5fd" fillOpacity="0.22" />
        <polygon points={middleBand} fill="#2563eb" fillOpacity="0.18" />
        <polyline fill="none" stroke="#1d4ed8" strokeWidth="3.5" points={medianLine} />

        {bandPoints.map((point, index) => (
          <text key={rows[index]?.year} x={point.x} y={height - 12} textAnchor="middle" fontSize="11" fill="#7b766d">
            {rows[index]?.year}
          </text>
        ))}
      </svg>
    </div>
  );
}
