/**
 * Single source of truth for the data model.
 * These types mirror the Postgres schema in supabase/schema.sql 1:1,
 * and the Dexie stores in src/lib/db.ts mirror them again for offline use.
 *
 * Rule: every syncable row carries `id` (uuid, generated client-side so it
 * works offline) and `updated_at` (ISO string, used for last-write-wins).
 */

export type UUID = string;
export type ISODate = string; // "2026-12-26"
export type ISODateTime = string; // "2026-12-26T05:31:00.000Z"

export type Sex = "male" | "female";
export type Goal = "cut" | "maintain" | "bulk";
export type ActivityLevel = "sedentary" | "light" | "moderate" | "active" | "very_active";
export type WeightUnit = "kg" | "lb";

export type MovementPattern =
  | "horizontal_push"
  | "vertical_push"
  | "horizontal_pull"
  | "vertical_pull"
  | "squat"
  | "hinge"
  | "lunge"
  | "carry"
  | "isolation"
  | "core"
  | "cardio";

export type MuscleGroup =
  | "chest"
  | "back"
  | "lats"
  | "traps"
  | "shoulders"
  | "biceps"
  | "triceps"
  | "forearms"
  | "quads"
  | "hamstrings"
  | "glutes"
  | "calves"
  | "abs"
  | "obliques"
  | "neck"
  | "full_body";

export type Equipment =
  | "barbell"
  | "dumbbell"
  | "machine"
  | "cable"
  | "smith"
  | "kettlebell"
  | "bodyweight"
  | "band"
  | "plate"
  | "other";

export type SetType = "normal" | "warmup" | "dropset" | "failure" | "amrap";
export type PhotoPose = "front" | "side" | "back";
export type MealSlot = "breakfast" | "lunch" | "dinner" | "snack";
export type PrKind = "e1rm" | "weight" | "reps" | "volume";

export interface Profile {
  id: UUID; // == auth.users.id
  display_name: string | null;
  sex: Sex;
  birth_date: ISODate | null;
  height_cm: number | null;
  weight_unit: WeightUnit;
  activity_level: ActivityLevel;
  goal: Goal;
  /** Macro targets. null => derived from stats via lib/calc.ts */
  target_kcal: number | null;
  target_protein_g: number | null;
  target_carbs_g: number | null;
  target_fat_g: number | null;
  default_rest_seconds: number;
  photo_reminder_days: number; // 14 = bi-weekly
  last_photo_prompt_on: ISODate | null;
  updated_at: ISODateTime;
}

export interface Exercise {
  id: UUID;
  /** null for the seeded global library; set for your own custom exercises. */
  user_id: UUID | null;
  name: string;
  slug: string;
  primary_muscle: MuscleGroup;
  secondary_muscles: MuscleGroup[];
  equipment: Equipment;
  movement_pattern: MovementPattern;
  /** Demo GIF / animation URL (wger or ExerciseDB). */
  demo_url: string | null;
  form_cues: string[];
  is_custom: boolean;
  source: "wger" | "exercisedb" | "builtin" | "custom";
  external_id: string | null;
  updated_at: ISODateTime;
  deleted_at: ISODateTime | null;
}

export interface Routine {
  id: UUID;
  user_id: UUID | null; // null = shipped template
  name: string;
  description: string | null;
  /** 0=Sun .. 6=Sat. Empty => unscheduled. */
  days_of_week: number[];
  order_index: number;
  is_template: boolean;
  updated_at: ISODateTime;
  deleted_at: ISODateTime | null;
}

export interface RoutineExercise {
  id: UUID;
  routine_id: UUID;
  exercise_id: UUID;
  order_index: number;
  target_sets: number;
  target_reps_low: number;
  target_reps_high: number;
  target_rpe: number | null;
  rest_seconds: number;
  /** Exercises sharing a group number are a superset. null = standalone. */
  superset_group: number | null;
  notes: string | null;
  updated_at: ISODateTime;
}

export interface Workout {
  id: UUID;
  user_id: UUID;
  routine_id: UUID | null;
  name: string;
  started_at: ISODateTime;
  finished_at: ISODateTime | null;
  notes: string | null;
  /** Denormalised so History/Dashboard never has to sum sets. */
  total_volume_kg: number;
  total_sets: number;
  updated_at: ISODateTime;
  deleted_at: ISODateTime | null;
}

export interface WorkoutSet {
  id: UUID;
  workout_id: UUID;
  exercise_id: UUID;
  /** Order of this exercise within the workout. */
  exercise_order: number;
  /** Order of this set within the exercise. */
  set_index: number;
  superset_group: number | null;
  set_type: SetType;
  weight_kg: number;
  reps: number;
  rpe: number | null;
  is_complete: boolean;
  notes: string | null;
  /** Epley estimate, stored so charts don't recompute on every render. */
  est_1rm: number;
  is_pr: boolean;
  completed_at: ISODateTime | null;
  updated_at: ISODateTime;
}

export interface BodyMetric {
  id: UUID;
  user_id: UUID;
  measured_on: ISODate;
  weight_kg: number | null;
  body_fat_pct: number | null;
  chest_cm: number | null;
  waist_cm: number | null;
  arm_cm: number | null;
  thigh_cm: number | null;
  shoulder_cm: number | null;
  notes: string | null;
  updated_at: ISODateTime;
}

export interface ProgressPhoto {
  id: UUID;
  user_id: UUID;
  taken_on: ISODate;
  pose: PhotoPose;
  /** Path inside the Supabase Storage bucket. */
  storage_path: string;
  width: number;
  height: number;
  bytes: number;
  /** Set only while offline: the compressed WebP waiting to upload. */
  updated_at: ISODateTime;
  deleted_at: ISODateTime | null;
}

export interface Food {
  id: UUID;
  user_id: UUID | null;
  name: string;
  brand: string | null;
  barcode: string | null;
  serving_size_g: number;
  serving_label: string | null;
  kcal_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  source: "off" | "custom";
  is_favourite: boolean;
  updated_at: ISODateTime;
}

export interface MealItem {
  food_id: UUID | null;
  name: string;
  grams: number;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface Meal {
  id: UUID;
  user_id: UUID;
  eaten_on: ISODate;
  slot: MealSlot;
  name: string;
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  items: MealItem[];
  /** Saved as a one-tap favourite meal. */
  is_favourite_template: boolean;
  updated_at: ISODateTime;
  deleted_at: ISODateTime | null;
}

export interface PersonalRecord {
  id: UUID;
  user_id: UUID;
  exercise_id: UUID;
  kind: PrKind;
  value: number;
  weight_kg: number | null;
  reps: number | null;
  workout_id: UUID | null;
  achieved_on: ISODate;
  updated_at: ISODateTime;
}

/** Local-only. Never synced. */
export interface SyncQueueItem {
  seq?: number;
  table: SyncTable;
  row_id: UUID;
  op: "upsert" | "delete";
  payload: Record<string, unknown> | null;
  updated_at: ISODateTime;
  tries: number;
  last_error: string | null;
}

export type SyncTable =
  | "profiles"
  | "exercises"
  | "routines"
  | "routine_exercises"
  | "workouts"
  | "workout_sets"
  | "body_metrics"
  | "progress_photos"
  | "foods"
  | "meals"
  | "personal_records";

/** Local-only. Blobs waiting for Storage upload while offline. */
export interface PendingPhotoBlob {
  photo_id: UUID;
  blob: Blob;
  storage_path: string;
}

/** Local-only key/value: sync cursors, pin hash, device settings. */
export interface KV {
  key: string;
  value: unknown;
}

/** Hydrated shape used by the active-workout screen. */
export interface ActiveExerciseBlock {
  exercise: Exercise;
  exercise_order: number;
  superset_group: number | null;
  rest_seconds: number;
  target_sets: number;
  target_reps_low: number;
  target_reps_high: number;
  sets: WorkoutSet[];
  /** "last time: 80kg x 8, 80kg x 7" */
  lastSession: WorkoutSet[];
}
