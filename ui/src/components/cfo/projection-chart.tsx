"use client";

import type { CFOProjectionRow } from "@/lib/types";

type ProjectionSeries = {
  label: string;
  color: string;
  rows: CFOProjectionRow[];
};

function formatCompactCurrency(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

function buildSeries(rows: CFOProjectionRow[], comparisonSeries?: ProjectionSeries[]) {
  if (comparisonSeries && comparisonSeries.length > 0) {
    return comparisonSeries.filter((series) => series.rows.length > 0);
  }

  return [
    { label: "Net worth", color: "#7c5cff", rows },
    {
      label: "Invested + retirement",
      color: "#d97706",
      rows: rows.map((row) => ({
        ...row,
        netWorth: row.investedAssets + row.retirementAssets,
      })),
    },
  ];
}

export function ProjectionChart({
  rows,
  comparisonSeries,
}: {
  rows: CFOProjectionRow[];
  comparisonSeries?: ProjectionSeries[];
}) {
  const series = buildSeries(rows, comparisonSeries);

  if (rows.length < 2 || series.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-background px-4 py-10 text-center text-sm text-muted-foreground">
        Add more projection years to show a chart.
      </div>
    );
  }

  const width = 720;
  const height = 300;
  const padding = 42;
  const values = series.flatMap((item) => item.rows.map((row) => row.netWorth));
  const maxValue = Math.max(...values, 1);
  const minValue = Math.min(...values, 0);
  const xStep = (width - padding * 2) / Math.max(rows.length - 1, 1);
  const yRange = maxValue - minValue || 1;
  const tickValues = Array.from({ length: 4 }, (_, index) => minValue + (yRange / 3) * index).reverse();

  function point(value: number, index: number) {
    const x = padding + index * xStep;
    const y = height - padding - ((value - minValue) / yRange) * (height - padding * 2);
    return `${x},${y}`;
  }

  function yPosition(value: number) {
    return height - padding - ((value - minValue) / yRange) * (height - padding * 2);
  }

  const zeroLine = minValue < 0 && maxValue > 0 ? yPosition(0) : null;

  return (
    <div className="space-y-4 rounded-3xl border border-border bg-background p-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
        <div className="flex flex-wrap items-center gap-4 text-sm">
          {series.map((item, index) => (
            <div key={item.label} className="flex items-center gap-2">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: item.color, opacity: index === 0 ? 1 : 0.75 }}
              />
              {item.label}
            </div>
          ))}
        </div>
        <div className="grid gap-2 text-xs text-muted-foreground md:grid-cols-2">
          <span>Start: {formatCompactCurrency(rows[0].netWorth)}</span>
          <span>Active ending: {formatCompactCurrency(rows[rows.length - 1].netWorth)}</span>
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
              stroke="#e5ddd0"
              strokeWidth="1"
              strokeDasharray="4 6"
            />
            <text x={padding - 8} y={yPosition(tick) + 4} textAnchor="end" fontSize="11" fill="#7b766d">
              {formatCompactCurrency(tick)}
            </text>
          </g>
        ))}

        {zeroLine !== null ? (
          <line x1={padding} y1={zeroLine} x2={width - padding} y2={zeroLine} stroke="#a8a29a" strokeWidth="1.5" />
        ) : null}

        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#d7cfbe" strokeWidth="1" />
        <line x1={padding} y1={padding} x2={padding} y2={height - padding} stroke="#d7cfbe" strokeWidth="1" />

        {series.map((item, seriesIndex) => {
          const path = item.rows.map((row, rowIndex) => point(row.netWorth, rowIndex)).join(" ");
          return (
            <g key={item.label}>
              <polyline
                fill="none"
                stroke={item.color}
                strokeWidth={seriesIndex === 0 ? "3.5" : "2.25"}
                strokeOpacity={seriesIndex === 0 ? "1" : "0.7"}
                strokeDasharray={seriesIndex === 0 ? undefined : "6 6"}
                points={path}
              />
              {item.rows.map((row, rowIndex) => {
                const [cx, cy] = point(row.netWorth, rowIndex).split(",");
                return <circle key={`${item.label}-${row.year}`} cx={cx} cy={cy} r={seriesIndex === 0 ? "3.5" : "3"} fill={item.color} fillOpacity={seriesIndex === 0 ? "1" : "0.7"} />;
              })}
            </g>
          );
        })}
      </svg>

      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <span>{rows[0].year}</span>
        <span>{rows[Math.floor(rows.length / 2)]?.year}</span>
        <span>{rows[rows.length - 1].year}</span>
      </div>
    </div>
  );
}
