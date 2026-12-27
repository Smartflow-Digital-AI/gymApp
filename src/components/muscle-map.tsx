"use client";

import { useId } from "react";
import body from "@/lib/body-map.json";
import { cn, titleCase } from "@/lib/utils";
import type { MuscleGroup } from "@/lib/types";

/**
 * Anatomical muscle map — the thing every decent training app has and this one
 * was missing. Front and back silhouettes with per-muscle regions that light up
 * by intensity.
 *
 * Two jobs:
 *  - exercise view: primary muscle at full intensity, secondary at half
 *  - volume view:   weekly hard sets per muscle, as a heatmap
 *
 * Colour is a single-hue sequential ramp (validated: monotone lightness,
 * adjacent ΔL ≥ 0.06, one hue family). Intensity is never the only signal —
 * every surface that uses this also shows the numbers.
 */

/** 4 data steps + a separate "not worked" neutral, which is not a ramp step. */
const RAMP = ["#4A5A1C", "#6A8415", "#9ACB0C", "#CEFF0A"] as const;
const NONE = "#40404A";
const SILHOUETTE = "#26262C";

type Region = string;

/** Our MuscleGroup enum -> the regions drawn in body-map.json. */
const REGION_FOR: Partial<Record<MuscleGroup, Region[]>> = {
  chest: ["chest"],
  back: ["back", "lats"],
  lats: ["lats"],
  traps: ["traps"],
  shoulders: ["shoulders"],
  biceps: ["biceps"],
  triceps: ["triceps"],
  forearms: ["forearms"],
  quads: ["quads"],
  hamstrings: ["hamstrings"],
  glutes: ["glutes"],
  calves: ["calves"],
  abs: ["abs"],
  obliques: ["obliques"],
  full_body: [
    "chest", "lats", "back", "traps", "shoulders", "biceps", "triceps",
    "forearms", "quads", "hamstrings", "glutes", "calves", "abs", "obliques",
  ],
  // neck has no drawn region — it falls through silently
};

export type Highlights = Partial<Record<MuscleGroup, number>>;

/** Collapse MuscleGroup intensities onto drawn regions, keeping the max. */
function toRegions(highlights: Highlights): Record<Region, number> {
  const out: Record<Region, number> = {};
  for (const [muscle, value] of Object.entries(highlights)) {
    if (!value) continue;
    for (const region of REGION_FOR[muscle as MuscleGroup] ?? []) {
      out[region] = Math.max(out[region] ?? 0, value);
    }
  }
  return out;
}

function colourFor(intensity: number | undefined): string {
  if (!intensity || intensity <= 0) return NONE;
  const idx = Math.min(RAMP.length - 1, Math.max(0, Math.ceil(intensity * RAMP.length) - 1));
  return RAMP[idx];
}

function BodyView({
  view,
  regions,
  idPrefix,
}: {
  view: "front" | "back";
  regions: Record<Region, number>;
  idPrefix: string;
}) {
  const v = body[view] as { muscles: Record<string, { left?: string[]; center?: string[] }> };

  return (
    <svg
      viewBox={body.viewBox}
      className="h-full w-auto"
      role="img"
      aria-labelledby={`${idPrefix}-${view}`}
    >
      <title id={`${idPrefix}-${view}`}>
        {view === "front" ? "Front" : "Back"} view of the body with worked muscles highlighted
      </title>

      {/* silhouette */}
      {body.base.map((d, i) => (
        <path key={`b${i}`} d={d} fill={SILHOUETTE} />
      ))}
      {body.baseLeft.map((d, i) => (
        <g key={`l${i}`}>
          <path d={d} fill={SILHOUETTE} />
          <path d={d} fill={SILHOUETTE} transform="translate(200,0) scale(-1,1)" />
        </g>
      ))}

      {/* muscle regions */}
      {Object.entries(v.muscles).map(([region, group]) => {
        const fill = colourFor(regions[region]);
        return (
          <g key={region}>
            {(group.center ?? []).map((d, i) => (
              <path key={`c${i}`} d={d} fill={fill} />
            ))}
            {(group.left ?? []).map((d, i) => (
              <g key={`s${i}`}>
                <path d={d} fill={fill} />
                <path d={d} fill={fill} transform="translate(200,0) scale(-1,1)" />
              </g>
            ))}
          </g>
        );
      })}
    </svg>
  );
}

export function MuscleMap({
  highlights,
  view = "both",
  height = 180,
  className,
}: {
  highlights: Highlights;
  view?: "front" | "back" | "both";
  height?: number;
  className?: string;
}) {
  const id = useId();
  const regions = toRegions(highlights);
  const views: ("front" | "back")[] = view === "both" ? ["front", "back"] : [view];

  return (
    <div className={cn("flex items-end justify-center gap-3", className)} style={{ height }}>
      {views.map((v) => (
        <BodyView key={v} view={v} regions={regions} idPrefix={id} />
      ))}
    </div>
  );
}

/**
 * Map + a named list of what's lit. The list is the part that does the work for
 * anyone who can't separate the colour steps.
 */
export function MuscleMapWithKey({
  primary,
  secondary = [],
  height = 170,
  className,
}: {
  primary: MuscleGroup;
  secondary?: MuscleGroup[];
  height?: number;
  className?: string;
}) {
  const highlights: Highlights = { [primary]: 1 };
  for (const m of secondary) if (!highlights[m]) highlights[m] = 0.5;

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <MuscleMap highlights={highlights} height={height} className="shrink-0" />
      <ul className="min-w-0 flex-1 space-y-1.5 text-sm">
        <li className="flex items-center gap-2">
          <span className="size-3 shrink-0 rounded-sm" style={{ background: RAMP[3] }} aria-hidden />
          <span className="truncate">{titleCase(primary)}</span>
          <span className="ml-auto shrink-0 text-[10px] uppercase tracking-wide text-muted-foreground">
            Primary
          </span>
        </li>
        {secondary.map((m) => (
          <li key={m} className="flex items-center gap-2">
            <span className="size-3 shrink-0 rounded-sm" style={{ background: RAMP[1] }} aria-hidden />
            <span className="truncate text-muted-foreground">{titleCase(m)}</span>
          </li>
        ))}
        {!secondary.length && (
          <li className="text-[11px] text-muted-foreground">No secondary muscles recorded</li>
        )}
      </ul>
    </div>
  );
}

/** Legend for the weekly-volume heatmap. */
export function VolumeMapLegend({ className }: { className?: string }) {
  const labels = ["1–4", "5–9", "10–14", "15+"];
  return (
    <div className={cn("flex items-center justify-center gap-3", className)}>
      <span className="text-[10px] uppercase tracking-widest text-muted-foreground">Sets</span>
      {RAMP.map((c, i) => (
        <span key={c} className="flex items-center gap-1">
          <span className="size-2.5 rounded-sm" style={{ background: c }} aria-hidden />
          <span className="num text-[10px] text-muted-foreground">{labels[i]}</span>
        </span>
      ))}
    </div>
  );
}

/** Weekly sets -> ramp position. 15+ hard sets a week is the top step. */
export function setsToIntensity(sets: number): number {
  if (sets <= 0) return 0;
  if (sets < 5) return 0.25;
  if (sets < 10) return 0.5;
  if (sets < 15) return 0.75;
  return 1;
}
