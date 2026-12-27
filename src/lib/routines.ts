"use client";

import { db, nowISO, put, remove, uid } from "./db";
import { PROGRAM_TEMPLATES, type ProgramTemplate } from "./seed/routines";
import type { Routine, RoutineExercise, UUID } from "./types";

/**
 * Routine management. Templates are installed by resolving slugs against the
 * local exercise library, so a template still works after a library reseed.
 */

export async function installProgram(
  program: ProgramTemplate,
  userId: UUID,
): Promise<{ installed: number; missing: string[] }> {
  const exercises = await db.exercises.toArray();
  const bySlug = new Map(exercises.map((e) => [e.slug, e]));
  const missing: string[] = [];
  let installed = 0;

  const existingCount = await db.routines.count();

  for (const [i, tpl] of program.routines.entries()) {
    const routine: Routine = {
      id: uid(),
      user_id: userId,
      name: tpl.name,
      description: tpl.description || program.blurb,
      days_of_week: tpl.days,
      order_index: existingCount + i,
      is_template: false,
      updated_at: nowISO(),
      deleted_at: null,
    };
    await put("routines", routine);
    installed++;

    for (const [order, ex] of tpl.exercises.entries()) {
      const match = bySlug.get(ex.slug);
      if (!match) {
        missing.push(ex.slug);
        continue;
      }
      const row: RoutineExercise = {
        id: uid(),
        routine_id: routine.id,
        exercise_id: match.id,
        order_index: order,
        target_sets: ex.sets,
        target_reps_low: ex.reps[0],
        target_reps_high: ex.reps[1],
        target_rpe: ex.rpe ?? null,
        rest_seconds: ex.rest,
        superset_group: ex.superset ?? null,
        notes: ex.notes ?? null,
        updated_at: nowISO(),
      };
      await put("routine_exercises", row);
    }
  }

  return { installed, missing: Array.from(new Set(missing)) };
}

export function programTemplates(): ProgramTemplate[] {
  return PROGRAM_TEMPLATES;
}

export async function createRoutine(userId: UUID, name: string): Promise<Routine> {
  const count = await db.routines.count();
  return put("routines", {
    id: uid(),
    user_id: userId,
    name,
    description: null,
    days_of_week: [],
    order_index: count,
    is_template: false,
    updated_at: nowISO(),
    deleted_at: null,
  });
}

export async function addExerciseToRoutine(
  routineId: UUID,
  exerciseId: UUID,
  opts?: Partial<Omit<RoutineExercise, "id" | "routine_id" | "exercise_id">>,
): Promise<RoutineExercise> {
  const siblings = await db.routine_exercises.where("routine_id").equals(routineId).toArray();
  return put("routine_exercises", {
    id: uid(),
    routine_id: routineId,
    exercise_id: exerciseId,
    order_index: siblings.length,
    target_sets: 3,
    target_reps_low: 8,
    target_reps_high: 12,
    target_rpe: null,
    rest_seconds: 120,
    superset_group: null,
    notes: null,
    updated_at: nowISO(),
    ...opts,
  });
}

export async function deleteRoutine(routineId: UUID): Promise<void> {
  const items = await db.routine_exercises.where("routine_id").equals(routineId).toArray();
  for (const it of items) await remove("routine_exercises", it.id, false);
  await remove("routines", routineId);
}

export async function reorderRoutineExercises(routineId: UUID, orderedIds: UUID[]): Promise<void> {
  const items = await db.routine_exercises.where("routine_id").equals(routineId).toArray();
  for (const it of items) {
    const idx = orderedIds.indexOf(it.id);
    if (idx >= 0 && idx !== it.order_index) {
      await put("routine_exercises", { ...it, order_index: idx });
    }
  }
}

/** Routine(s) scheduled for a given weekday. 0 = Sunday. */
export async function routinesForDay(day: number): Promise<Routine[]> {
  const all = await db.routines.filter((r) => !r.deleted_at).toArray();
  return all
    .filter((r) => r.days_of_week.includes(day))
    .sort((a, b) => a.order_index - b.order_index);
}

export async function todaysRoutine(): Promise<Routine | null> {
  const list = await routinesForDay(new Date().getDay());
  return list[0] ?? null;
}
