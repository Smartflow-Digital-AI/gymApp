"use client";

import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { CHART, axisProps } from "./chart-theme";
import { titleCase } from "@/lib/utils";

export interface MuscleVolume {
  muscle: string;
  sets: number;
}

/**
 * Weekly hard sets per muscle group. Magnitude, so length carries the value
 * and colour stays constant — a single hue, with the under-target bars dimmed
 * and labelled rather than recoloured by rank.
 */
export function VolumeChart({
  data,
  weeklyTarget = 10,
  height,
}: {
  data: MuscleVolume[];
  weeklyTarget?: number;
  height?: number;
}) {
  if (!data.length) {
    return <p className="py-8 text-center text-sm text-muted-foreground">No sets logged this week yet.</p>;
  }

  const sorted = [...data].sort((a, b) => b.sets - a.sets);
  const h = height ?? Math.max(160, sorted.length * 28);

  return (
    <ResponsiveContainer width="100%" height={h}>
      <BarChart data={sorted} layout="vertical" margin={{ top: 4, right: 34, bottom: 0, left: 0 }}>
        <CartesianGrid stroke={CHART.grid} horizontal={false} />
        <XAxis type="number" {...axisProps} hide />
        <YAxis
          type="category"
          dataKey="muscle"
          {...axisProps}
          width={78}
          tickFormatter={(v: string) => titleCase(v)}
        />
        <Bar dataKey="sets" radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false}>
          {sorted.map((d) => (
            <Cell
              key={d.muscle}
              fill={d.sets >= weeklyTarget ? CHART.primary : CHART.muted}
            />
          ))}
          <LabelList
            dataKey="sets"
            position="right"
            fill={CHART.text}
            fontSize={11}
            formatter={(v: number) => `${v}`}
          />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
