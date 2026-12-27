import rows from "./exercises.json";
import type { Equipment, Exercise, MovementPattern, MuscleGroup } from "../types";

/**
 * Built-in library (75 movements). Ships in the bundle so the app is fully
 * usable offline on first launch, before (or instead of) the wger/ExerciseDB
 * fetch.
 *
 * The data lives in exercises.json so that scripts/seed-exercises.mjs can load
 * exactly the same list without duplicating it.
 */
interface SeedRow {
  name: string;
  slug: string;
  primary_muscle: string;
  secondary_muscles: string[];
  equipment: string;
  movement_pattern: string;
  form_cues: string[];
}

export const BUILTIN_EXERCISES: Omit<
  Exercise,
  "id" | "user_id" | "updated_at" | "deleted_at"
>[] = (rows as SeedRow[]).map((r) => ({
  name: r.name,
  slug: r.slug,
  primary_muscle: r.primary_muscle as MuscleGroup,
  secondary_muscles: r.secondary_muscles as MuscleGroup[],
  equipment: r.equipment as Equipment,
  movement_pattern: r.movement_pattern as MovementPattern,
  demo_url: null,
  form_cues: r.form_cues,
  is_custom: false,
  source: "builtin" as const,
  external_id: null,
}));
