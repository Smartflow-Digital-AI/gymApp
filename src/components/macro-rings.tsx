"use client";

import { cn } from "@/lib/utils";
import { CHART } from "./charts/chart-theme";

interface Ring {
  key: "protein" | "carbs" | "fat";
  label: string;
  value: number;
  target: number;
  color: string;
}

/**
 * Three concentric arcs: protein outermost because it's the one that matters.
 * Each ring is labelled with its name and grams — identity is never colour alone.
 */
export function MacroRings({
  kcal,
  kcalTarget,
  protein,
  proteinTarget,
  carbs,
  carbsTarget,
  fat,
  fatTarget,
  size = 176,
}: {
  kcal: number;
  kcalTarget: number;
  protein: number;
  proteinTarget: number;
  carbs: number;
  carbsTarget: number;
  fat: number;
  fatTarget: number;
  size?: number;
}) {
  const rings: Ring[] = [
    { key: "protein", label: "Protein", value: protein, target: proteinTarget, color: CHART.protein },
    { key: "carbs", label: "Carbs", value: carbs, target: carbsTarget, color: CHART.carbs },
    { key: "fat", label: "Fat", value: fat, target: fatTarget, color: CHART.fat },
  ];

  const stroke = 11;
  const gap = 5;
  const center = size / 2;

  return (
    <div className="flex items-center gap-4">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Macro progress">
          <g transform={`rotate(-90 ${center} ${center})`}>
            {rings.map((r, i) => {
              const radius = center - stroke / 2 - i * (stroke + gap);
              const circumference = 2 * Math.PI * radius;
              const pct = r.target > 0 ? Math.min(1, r.value / r.target) : 0;
              return (
                <g key={r.key}>
                  <circle
                    cx={center}
                    cy={center}
                    r={radius}
                    fill="none"
                    stroke="hsl(240 5% 16%)"
                    strokeWidth={stroke}
                  />
                  <circle
                    cx={center}
                    cy={center}
                    r={radius}
                    fill="none"
                    stroke={r.color}
                    strokeWidth={stroke}
                    strokeLinecap="round"
                    strokeDasharray={`${circumference * pct} ${circumference}`}
                    className="transition-[stroke-dasharray] duration-500"
                  />
                </g>
              );
            })}
          </g>
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="num text-[1.6rem] font-bold leading-none">{Math.round(kcal)}</span>
          <span className="text-[10px] uppercase tracking-widest text-muted-foreground">
            of {kcalTarget} kcal
          </span>
        </div>
      </div>

      <ul className="flex-1 space-y-2">
        {rings.map((r) => (
          <li key={r.key} className="flex items-baseline gap-2">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden />
            <span className="w-14 shrink-0 text-xs text-muted-foreground">{r.label}</span>
            <span className="num text-sm font-semibold">{Math.round(r.value)}</span>
            <span className={cn("num text-xs text-muted-foreground")}>/ {r.target} g</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
