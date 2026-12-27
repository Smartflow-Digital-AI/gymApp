"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { MuscleMap, type Highlights } from "./muscle-map";
import { titleCase } from "@/lib/utils";
import type { MuscleGroup, UUID } from "@/lib/types";

/**
 * "What this session covers" — aggregates the muscles across a set of
 * exercises and lights them on the body. Primary muscles at full intensity,
 * secondary at half.
 *
 * Pass either a routine's exercise ids or a finished workout's.
 */
export function SessionCoverage({
  exerciseIds,
  height = 180,
  showList = true,
}: {
  exerciseIds: UUID[];
  height?: number;
  showList?: boolean;
}) {
  const data = useLiveQuery(async () => {
    const highlights: Highlights = {};
    const primaries = new Set<MuscleGroup>();

    for (const id of exerciseIds) {
      const ex = await db.exercises.get(id);
      if (!ex) continue;
      highlights[ex.primary_muscle] = 1;
      primaries.add(ex.primary_muscle);
      for (const m of ex.secondary_muscles) {
        highlights[m] = Math.max(highlights[m] ?? 0, 0.5);
      }
    }
    return { highlights, primaries: Array.from(primaries) };
  }, [exerciseIds.join(",")]);

  if (!data) return null;

  return (
    <div>
      <MuscleMap highlights={data.highlights} height={height} />
      {showList && !!data.primaries.length && (
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          {data.primaries.map(titleCase).join(" · ")}
        </p>
      )}
    </div>
  );
}
