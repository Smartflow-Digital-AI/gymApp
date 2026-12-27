"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { format, parseISO } from "date-fns";
import { CHART, axisProps, tooltipStyle } from "./chart-theme";

export interface StrengthPoint {
  date: string;
  e1rm: number;
  topWeight: number;
  topReps: number;
}

/**
 * Estimated 1RM over time for one exercise. One series, so no legend —
 * the card title names it.
 */
export function StrengthChart({
  points,
  unit = "kg",
  height = 190,
}: {
  points: StrengthPoint[];
  unit?: string;
  height?: number;
}) {
  if (points.length < 2) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Two sessions needed before there's a line to draw.
      </p>
    );
  }

  const data = points.map((p) => ({ ...p, label: format(parseISO(p.date), "d MMM") }));
  const vals = data.map((d) => d.e1rm);
  const pad = Math.max(2, (Math.max(...vals) - Math.min(...vals)) * 0.2);

  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
        <CartesianGrid stroke={CHART.grid} vertical={false} />
        <XAxis dataKey="label" {...axisProps} minTickGap={28} />
        <YAxis {...axisProps} width={46} domain={[Math.floor(Math.min(...vals) - pad), Math.ceil(Math.max(...vals) + pad)]} />
        <Tooltip
          {...tooltipStyle}
          formatter={(v: number) => [`${v} ${unit}`, "Est. 1RM"]}
          labelFormatter={(label: string, payload) => {
            const p = payload?.[0]?.payload as StrengthPoint | undefined;
            return p ? `${label} · best ${p.topWeight}${unit} × ${p.topReps}` : label;
          }}
        />
        <Line
          type="monotone"
          dataKey="e1rm"
          stroke={CHART.primary}
          strokeWidth={2}
          dot={{ r: 3, fill: CHART.primary, strokeWidth: 0 }}
          activeDot={{ r: 5, strokeWidth: 0 }}
          isAnimationActive={false}
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
