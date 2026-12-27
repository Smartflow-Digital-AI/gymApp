"use client";

import { db, nowISO, put, remove, uid } from "./db";
import { estimate1RM, setVolume, workingSets } from "./calc";
import { todayISO } from "./utils";
import type {
  ActiveExerciseBlock,
  Exercise,
  PersonalRecord,
  Routine,
  SetType,
  UUID,
  Workout,
  WorkoutSet,
} from "./types";

const ACTIVE_KEY = "active_workout_id";

/* ------------------------------------------------------------------ */
/* Lifecycle                                                           */
/* ------------------------------------------------------------------ */

export async function getActiveWorkoutId(): Promise<UUID | null> {
  const row = await db.kv.get(ACTIVE_KEY);
  return (row?.value as UUID) ?? null;
}

/**
 * Start a workout, optionally from a routine. Pre-creates the planned sets
 * with last session's weight/reps already filled in, so the whole session is
 * "adjust the number, tap the tick".
 */
export async function startWorkout(opts: {
  userId: UUID;
  routineId?: UUID | null;
  name?: string;
}): Promise<UUID> {
  const existing = await getActiveWorkoutId();
  if (existing) {
    const w = await db.workouts.get(existing);
    if (w && !w.finished_at) return existing;
  }

  let name = opts.name ?? "Quick workout";
  let routine: Routine | undefined;
  if (opts.routineId) {
    routine = await db.routines.get(opts.routineId);
    if (routine) name = routine.name;
  }

  const workout: Workout = {
    id: uid(),
    user_id: opts.userId,
    routine_id: opts.routineId ?? null,
    name,
    started_at: nowISO(),
    finished_at: null,
    notes: null,
    total_volume_kg: 0,
    total_sets: 0,
    updated_at: nowISO(),
    deleted_at: null,
  };
  await put("workouts", workout);
  await db.kv.put({ key: ACTIVE_KEY, value: workout.id });

  if (opts.routineId) await prefillFromRoutine(workout.id, opts.routineId);
  return workout.id;
}

async function prefillFromRoutine(workoutId: UUID, routineId: UUID): Promise<void> {
  const planned = await db.routine_exercises
    .where("routine_id")
    .equals(routineId)
    .sortBy("order_index");

  for (const [order, re] of planned.entries()) {
    const previous = await lastSessionSets(re.exercise_id, workoutId);
    for (let i = 0; i < re.target_sets; i++) {
      const prev = previous[i] ?? previous[previous.length - 1];
      await addSet({
        workoutId,
        exerciseId: re.exercise_id,
        exerciseOrder: order,
        setIndex: i,
        supersetGroup: re.superset_group,
        weightKg: prev?.weight_kg ?? 0,
        reps: prev?.reps ?? re.target_reps_low,
        complete: false,
      });
    }
  }
}

export async function finishWorkout(workoutId: UUID): Promise<void> {
  const workout = await db.workouts.get(workoutId);
  if (!workout) return;

  const sets = await db.workout_sets.where("workout_id").equals(workoutId).toArray();

  // Drop empty, untouched placeholder sets so History stays honest.
  const empties = sets.filter((s) => !s.is_complete);
  for (const s of empties) await remove("workout_sets", s.id, false);

  const done = sets.filter((s) => s.is_complete);
  const volume = done.reduce((acc, s) => acc + setVolume(s), 0);

  await put("workouts", {
    ...workout,
    finished_at: nowISO(),
    total_volume_kg: Math.round(volume),
    total_sets: workingSets(done).length,
  });
  await db.kv.delete(ACTIVE_KEY);
}

export async function discardWorkout(workoutId: UUID): Promise<void> {
  const sets = await db.workout_sets.where("workout_id").equals(workoutId).toArray();
  for (const s of sets) await remove("workout_sets", s.id, false);
  await remove("workouts", workoutId);
  await db.kv.delete(ACTIVE_KEY);
}

/* ------------------------------------------------------------------ */
/* Sets                                                                */
/* ------------------------------------------------------------------ */

export async function addSet(opts: {
  workoutId: UUID;
  exerciseId: UUID;
  exerciseOrder: number;
  setIndex: number;
  supersetGroup?: number | null;
  setType?: SetType;
  weightKg?: number;
  reps?: number;
  rpe?: number | null;
  complete?: boolean;
}): Promise<WorkoutSet> {
  const weight = opts.weightKg ?? 0;
  const reps = opts.reps ?? 0;
  const row: WorkoutSet = {
    id: uid(),
    workout_id: opts.workoutId,
    exercise_id: opts.exerciseId,
    exercise_order: opts.exerciseOrder,
    set_index: opts.setIndex,
    superset_group: opts.supersetGroup ?? null,
    set_type: opts.setType ?? "normal",
    weight_kg: weight,
    reps,
    rpe: opts.rpe ?? null,
    is_complete: opts.complete ?? false,
    notes: null,
    est_1rm: estimate1RM(weight, reps),
    is_pr: false,
    completed_at: opts.complete ? nowISO() : null,
    updated_at: nowISO(),
  };
  return put("workout_sets", row);
}

/** Append one more set to an exercise, copying the last one's numbers. */
export async function addAnotherSet(
  workoutId: UUID,
  exerciseId: UUID,
  setType: SetType = "normal",
): Promise<WorkoutSet | null> {
  const sets = await db.workout_sets
    .where("workout_id")
    .equals(workoutId)
    .filter((s) => s.exercise_id === exerciseId)
    .sortBy("set_index");
  const last = sets[sets.length - 1];
  if (!last) return null;

  // A dropset starts ~20% lighter — that's the point of it.
  const weight = setType === "dropset" ? Math.round(last.weight_kg * 0.8 * 2) / 2 : last.weight_kg;

  return addSet({
    workoutId,
    exerciseId,
    exerciseOrder: last.exercise_order,
    setIndex: sets.length,
    supersetGroup: last.superset_group,
    setType,
    weightKg: weight,
    reps: last.reps,
    complete: false,
  });
}

export async function updateSet(id: UUID, patch: Partial<WorkoutSet>): Promise<void> {
  const current = await db.workout_sets.get(id);
  if (!current) return;
  const next: WorkoutSet = { ...current, ...patch };
  next.est_1rm = estimate1RM(next.weight_kg, next.reps);
  await put("workout_sets", next);
}

/**
 * Mark a set done. Returns any PRs it just set, so the UI can celebrate.
 */
export async function completeSet(
  id: UUID,
  userId: UUID,
): Promise<{ prs: PersonalRecord[] }> {
  const set = await db.workout_sets.get(id);
  if (!set) return { prs: [] };

  const next: WorkoutSet = {
    ...set,
    is_complete: true,
    completed_at: nowISO(),
    est_1rm: estimate1RM(set.weight_kg, set.reps),
  };

  const prs =
    next.set_type === "warmup" ? [] : await detectPRs(next, userId);
  next.is_pr = prs.length > 0;

  await put("workout_sets", next);
  for (const pr of prs) await put("personal_records", pr);
  return { prs };
}

export async function uncompleteSet(id: UUID): Promise<void> {
  const set = await db.workout_sets.get(id);
  if (!set) return;
  await put("workout_sets", { ...set, is_complete: false, completed_at: null, is_pr: false });
}

export async function deleteSet(id: UUID): Promise<void> {
  await remove("workout_sets", id, false);
}

/* ------------------------------------------------------------------ */
/* Personal records                                                    */
/* ------------------------------------------------------------------ */

/**
 * Three kinds of PR, all worth knowing about:
 *  - e1rm   : best estimated max (the real strength signal)
 *  - weight : heaviest weight moved for any reps
 *  - reps   : most reps at this weight or above
 */
async function detectPRs(set: WorkoutSet, userId: UUID): Promise<PersonalRecord[]> {
  const prior = await db.personal_records
    .where("exercise_id")
    .equals(set.exercise_id)
    .toArray();
  const best = (kind: PersonalRecord["kind"]) =>
    prior.filter((p) => p.kind === kind).reduce((a, p) => Math.max(a, p.value), 0);

  const out: PersonalRecord[] = [];
  const base = {
    user_id: userId,
    exercise_id: set.exercise_id,
    weight_kg: set.weight_kg,
    reps: set.reps,
    workout_id: set.workout_id,
    achieved_on: todayISO(),
    updated_at: nowISO(),
  };

  if (set.est_1rm > best("e1rm")) {
    out.push({ ...base, id: uid(), kind: "e1rm", value: set.est_1rm });
  }
  if (set.weight_kg > best("weight")) {
    out.push({ ...base, id: uid(), kind: "weight", value: set.weight_kg });
  }
  const repsAtWeight = prior
    .filter((p) => p.kind === "reps" && (p.weight_kg ?? 0) >= set.weight_kg)
    .reduce((a, p) => Math.max(a, p.value), 0);
  if (set.reps > repsAtWeight && set.weight_kg > 0) {
    out.push({ ...base, id: uid(), kind: "reps", value: set.reps });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Reads                                                               */
/* ------------------------------------------------------------------ */

/** The sets from the most recent *other* workout containing this exercise. */
export async function lastSessionSets(
  exerciseId: UUID,
  excludeWorkoutId?: UUID,
): Promise<WorkoutSet[]> {
  const sets = await db.workout_sets.where("exercise_id").equals(exerciseId).toArray();
  const done = sets.filter(
    (s) => s.is_complete && s.set_type !== "warmup" && s.workout_id !== excludeWorkoutId,
  );
  if (!done.length) return [];

  // Group by workout, pick the newest.
  const byWorkout = new Map<UUID, WorkoutSet[]>();
  for (const s of done) {
    const list = byWorkout.get(s.workout_id) ?? [];
    list.push(s);
    byWorkout.set(s.workout_id, list);
  }
  let newest: { at: number; sets: WorkoutSet[] } | null = null;
  for (const [workoutId, list] of byWorkout) {
    const w = await db.workouts.get(workoutId);
    if (!w?.finished_at) continue;
    const at = new Date(w.finished_at).getTime();
    if (!newest || at > newest.at) newest = { at, sets: list };
  }
  return (newest?.sets ?? []).sort((a, b) => a.set_index - b.set_index);
}

/** "80kg x 8, 80kg x 7, 77.5kg x 8" */
export function formatLastSession(sets: WorkoutSet[], unit: "kg" | "lb" = "kg"): string {
  if (!sets.length) return "No history yet";
  return sets
    .map((s) => `${Math.round(s.weight_kg * 10) / 10}${unit} × ${s.reps}`)
    .join(", ");
}

/** Everything the active-workout screen needs, in one pass. */
export async function hydrateWorkout(workoutId: UUID): Promise<ActiveExerciseBlock[]> {
  const sets = await db.workout_sets.where("workout_id").equals(workoutId).toArray();
  if (!sets.length) return [];

  const workout = await db.workouts.get(workoutId);
  const planned = workout?.routine_id
    ? await db.routine_exercises.where("routine_id").equals(workout.routine_id).toArray()
    : [];
  const plannedBy = new Map(planned.map((p) => [p.exercise_id, p]));

  const grouped = new Map<UUID, WorkoutSet[]>();
  for (const s of sets) {
    const list = grouped.get(s.exercise_id) ?? [];
    list.push(s);
    grouped.set(s.exercise_id, list);
  }

  const blocks: ActiveExerciseBlock[] = [];
  for (const [exerciseId, list] of grouped) {
    const exercise = await db.exercises.get(exerciseId);
    if (!exercise) continue;
    const plan = plannedBy.get(exerciseId);
    list.sort((a, b) => a.set_index - b.set_index);
    blocks.push({
      exercise,
      exercise_order: list[0].exercise_order,
      superset_group: list[0].superset_group,
      rest_seconds: plan?.rest_seconds ?? 120,
      target_sets: plan?.target_sets ?? list.length,
      target_reps_low: plan?.target_reps_low ?? 8,
      target_reps_high: plan?.target_reps_high ?? 12,
      sets: list,
      lastSession: await lastSessionSets(exerciseId, workoutId),
    });
  }
  return blocks.sort((a, b) => a.exercise_order - b.exercise_order);
}

/** Add an exercise to a workout already in progress. */
export async function addExerciseToWorkout(
  workoutId: UUID,
  exercise: Exercise,
  sets = 3,
): Promise<void> {
  const existing = await db.workout_sets.where("workout_id").equals(workoutId).toArray();
  const order = existing.length
    ? Math.max(...existing.map((s) => s.exercise_order)) + 1
    : 0;
  const previous = await lastSessionSets(exercise.id, workoutId);

  for (let i = 0; i < sets; i++) {
    const prev = previous[i] ?? previous[previous.length - 1];
    await addSet({
      workoutId,
      exerciseId: exercise.id,
      exerciseOrder: order,
      setIndex: i,
      weightKg: prev?.weight_kg ?? 0,
      reps: prev?.reps ?? 10,
      complete: false,
    });
  }
}

export async function removeExerciseFromWorkout(
  workoutId: UUID,
  exerciseId: UUID,
): Promise<void> {
  const sets = await db.workout_sets
    .where("workout_id")
    .equals(workoutId)
    .filter((s) => s.exercise_id === exerciseId)
    .toArray();
  for (const s of sets) await remove("workout_sets", s.id, false);
}

/** Make two adjacent exercises a superset (or break it). */
export async function setSupersetGroup(
  workoutId: UUID,
  exerciseIds: UUID[],
  group: number | null,
): Promise<void> {
  const sets = await db.workout_sets
    .where("workout_id")
    .equals(workoutId)
    .filter((s) => exerciseIds.includes(s.exercise_id))
    .toArray();
  for (const s of sets) await put("workout_sets", { ...s, superset_group: group });
}
