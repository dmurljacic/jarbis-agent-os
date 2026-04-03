"use client";

import { formatPercent } from "@/lib/simulation";

function polarToCartesian(cx: number, cy: number, radius: number, angle: number) {
  const radians = ((angle - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(radians),
    y: cy + radius * Math.sin(radians),
  };
}

function describeArc(cx: number, cy: number, radius: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, radius, endAngle);
  const end = polarToCartesian(cx, cy, radius, startAngle);
  const largeArcFlag = endAngle - startAngle <= 180 ? "0" : "1";
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArcFlag} 0 ${end.x} ${end.y}`;
}

export function SimulationProbabilityGauge({
  probability,
  threshold,
}: {
  probability: number;
  threshold: number;
}) {
  const safeProbability = Math.max(0, Math.min(probability, 1));
  const safeThreshold = Math.max(0, Math.min(threshold, 1));
  const color = safeProbability >= safeThreshold ? "#166534" : safeProbability >= safeThreshold - 0.1 ? "#b45309" : "#b91c1c";
  const endAngle = 180 * safeProbability;
  const thresholdAngle = 180 * safeThreshold;

  return (
    <div className="space-y-4 rounded-3xl border border-border bg-background p-4">
      <div className="text-center">
        <div className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Probability of success</div>
        <div className="mt-2 text-3xl font-semibold text-foreground">{formatPercent(safeProbability)}</div>
      </div>

      <svg viewBox="0 0 220 140" className="mx-auto w-full max-w-xs">
        <path d={describeArc(110, 110, 78, 0, 180)} fill="none" stroke="#e7e1d6" strokeWidth="16" strokeLinecap="round" />
        <path d={describeArc(110, 110, 78, 0, endAngle)} fill="none" stroke={color} strokeWidth="16" strokeLinecap="round" />
        <line
          x1="110"
          y1="110"
          x2={polarToCartesian(110, 110, 92, thresholdAngle).x}
          y2={polarToCartesian(110, 110, 92, thresholdAngle).y}
          stroke="#57534e"
          strokeWidth="2"
          strokeDasharray="3 4"
        />
        <text x="110" y="132" textAnchor="middle" fontSize="12" fill="#7b766d">
          Target {formatPercent(safeThreshold)}
        </text>
      </svg>
    </div>
  );
}
