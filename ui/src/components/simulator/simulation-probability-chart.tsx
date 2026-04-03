"use client";

import { formatPercent, type SimulationResponse } from "@/lib/simulation";

type Point = {
  year: number;
  probability: number;
};

function buildPoints(result: SimulationResponse): Point[] {
  return result.yearly_results.map((year) => ({
    year: year.year,
    probability: year.probability_hit_target,
  }));
}

export function SimulationProbabilityChart({ result }: { result: SimulationResponse }) {
  const points = buildPoints(result);

  if (points.length < 2) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-background px-4 py-10 text-center text-sm text-muted-foreground">
        Add more projection years to show a probability chart.
      </div>
    );
  }

  const width = 720;
  const height = 280;
  const padding = 36;
  const xStep = (width - padding * 2) / Math.max(points.length - 1, 1);

  function xPosition(index: number) {
    return padding + index * xStep;
  }

  function yPosition(probability: number) {
    return height - padding - probability * (height - padding * 2);
  }

  const linePoints = points.map((point, index) => `${xPosition(index)},${yPosition(point.probability)}`).join(" ");
  const areaPoints = `${padding},${height - padding} ${linePoints} ${width - padding},${height - padding}`;
  const tickValues = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div className="space-y-4 rounded-3xl border border-border bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <div>
          <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Target probability</div>
          <div className="mt-1 text-lg font-semibold text-foreground">
            {formatPercent(points[points.length - 1]?.probability ?? 0)}
          </div>
        </div>
        <div className="text-xs text-muted-foreground">
          Tracks the cumulative chance of reaching the target by each year.
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
        <defs>
          <linearGradient id="simulationProbabilityFill" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.04" />
          </linearGradient>
        </defs>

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
              {formatPercent(tick)}
            </text>
          </g>
        ))}

        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#d7cfbe" strokeWidth="1" />
        <line x1={padding} y1={padding} x2={padding} y2={height - padding} stroke="#d7cfbe" strokeWidth="1" />

        <polygon points={areaPoints} fill="url(#simulationProbabilityFill)" />
        <polyline fill="none" stroke="#1d4ed8" strokeWidth="4" points={linePoints} />

        {points.map((point, index) => (
          <g key={point.year}>
            <circle cx={xPosition(index)} cy={yPosition(point.probability)} r="4" fill="#1d4ed8" />
            <text x={xPosition(index)} y={height - 12} textAnchor="middle" fontSize="11" fill="#7b766d">
              {point.year}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}
