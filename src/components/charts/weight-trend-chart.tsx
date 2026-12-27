"use client";

import {
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Scatter,
  Tooltip,
  XAxis,
  YAxis,
  ComposedChart,
} from "recharts";
import { format, parseISO } from "date-fns";
import { CHART, axisProps, tooltipStyle } from "./chart-theme";
import type { BodyMetric } from "@/lib/types";
import { weightTrend } from "@/lib/calc";

/**
 * Body weight. The 7-day moving average is the line; the raw daily weigh-ins
 * are faint dots behind it, because day-to-day scale noise is water, not fat.
 */
export function WeightTrendChart({
  metrics,
  unit = "kg",
  height = 200,
}: {
  metrics: BodyMetric[];
  unit?: string;
  height?: number;
}) {
  const data = weightTrend(metrics).map((d) => ({
    ...d,
    label: format(parseISO(d.date), "d MMM"),
  }));

  if (data.length < 2) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Log your weight a few more times and the trend line shows up here.
      </p>
    );
  }

  const values = data.flatMap((d) => [d.raw, d.trend]).filter((v): v is number => v != null);
  const pad = Math.max(0.5, (Math.max(...values) - Math.min(...values)) * 0.15);

  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
        <CartesianGrid stroke={CHART.grid} vertical={false} />
        <XAxis dataKey="label" {...axisProps} minTickGap={28} />
        <YAxis
          {...axisProps}
          width={46}
          domain={[
            Math.floor((Math.min(...values) - pad) * 10) / 10,
            Math.ceil((Math.max(...values) + pad) * 10) / 10,
          ]}
          tickFormatter={(v: number) => `${v}`}
        />
        <Tooltip
          {...tooltipStyle}
          formatter={(v: number, name) => [`${v} ${unit}`, name === "trend" ? "7-day avg" : "Weighed in"]}
        />
        <Scatter dataKey="raw" fill={CHART.muted} shape="circle" legendType="none" />
        <Line
          type="monotone"
          dataKey="trend"
          stroke={CHART.primary}
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 0 }}
          isAnimationActive={false}
        />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
