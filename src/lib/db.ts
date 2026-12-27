"use client";

import Dexie, { type Table } from "dexie";
import type {
  BodyMetric,
  Exercise,
  Food,
  KV,
  Meal,
  PendingPhotoBlob,
  PersonalRecord,
  Profile,
  ProgressPhoto,
  Routine,
  RoutineExercise,
  SyncQueueItem,
  SyncTable,
  UUID,
  Workout,
  WorkoutSet,
} from "./types";

/**
 * IndexedDB is the primary store. Postgres is a backup/sync target.
 * Nothing in the UI ever awaits the network.
 */
class GymDB extends Dexie {
  profiles!: Table<Profile, UUID>;
  exercises!: Table<Exercise, UUID>;
  routines!: Table<Routine, UUID>;
  routine_exercises!: Table<RoutineExercise, UUID>;
  workouts!: Table<Workout, UUID>;
  workout_sets!: Table<WorkoutSet, UUID>;
  body_metrics!: Table<BodyMetric, UUID>;
  progress_photos!: Table<ProgressPhoto, UUID>;
  foods!: Table<Food, UUID>;
  meals!: Table<Meal, UUID>;
  personal_records!: Table<PersonalRecord, UUID>;

  // local only
  sync_queue!: Table<SyncQueueItem, number>;
  photo_blobs!: Table<PendingPhotoBlob, UUID>;
  kv!: Table<KV, string>;

  constructor() {
    super("gym-tracker");
    this.version(1).stores({
      profiles: "id, updated_at",
      exercises:
        "id, name, slug, primary_muscle, equipment, movement_pattern, is_custom, updated_at, deleted_at",
      routines: "id, name, order_index, is_template, updated_at, deleted_at",
      routine_exercises: "id, routine_id, exercise_id, order_index, [routine_id+order_index]",
      workouts: "id, routine_id, started_at, finished_at, updated_at, deleted_at",
      workout_sets:
        "id, workout_id, exercise_id, [workout_id+exercise_order+set_index], [exercise_id+completed_at], completed_at, updated_at",
      body_metrics: "id, measured_on, updated_at",
      progress_photos: "id, taken_on, pose, [taken_on+pose], updated_at, deleted_at",
      foods: "id, name, barcode, is_favourite, updated_at",
      meals: "id, eaten_on, slot, [eaten_on+slot], is_favourite_template, updated_at, deleted_at",
      personal_records: "id, exercise_id, kind, [exercise_id+kind], achieved_on",

      sync_queue: "++seq, table, row_id, [table+row_id]",
      photo_blobs: "photo_id",
      kv: "key",
    });
  }
}

export const db = new GymDB();

/** The set of tables that get pushed/pulled. */
export const SYNC_TABLES: SyncTable[] = [
  "profiles",
  "exercises",
  "routines",
  "routine_exercises",
  "workouts",
  "workout_sets",
  "body_metrics",
  "progress_photos",
  "foods",
  "meals",
  "personal_records",
];

export function nowISO(): string {
  return new Date().toISOString();
}

export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  // Fallback for older WebViews
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * Write a row locally AND enqueue it for sync, in one transaction.
 * Every mutation in the app goes through here (or `remove`) — nothing
 * writes to a Dexie table directly, so the queue can never drift.
 */
export async function put<T extends { id: UUID; updated_at: string }>(
  table: SyncTable,
  row: T,
): Promise<T> {
  const next = { ...row, updated_at: nowISO() };
  await db.transaction("rw", db[table] as unknown as Table<unknown, UUID>, db.sync_queue, async () => {
    await (db[table] as unknown as Table<T, UUID>).put(next);
    await enqueue(table, next.id, "upsert", next as unknown as Record<string, unknown>, next.updated_at);
  });
  return next;
}

/** Soft delete where the table supports it, hard delete otherwise. */
export async function remove(table: SyncTable, id: UUID, soft = true): Promise<void> {
  const t = db[table] as unknown as Table<Record<string, unknown>, UUID>;
  await db.transaction("rw", t, db.sync_queue, async () => {
    const existing = await t.get(id);
    if (!existing) return;
    if (soft && "deleted_at" in existing) {
      const next = { ...existing, deleted_at: nowISO(), updated_at: nowISO() };
      await t.put(next);
      await enqueue(table, id, "upsert", next, next.updated_at as string);
    } else {
      await t.delete(id);
      await enqueue(table, id, "delete", null, nowISO());
    }
  });
}

/**
 * Collapse repeated edits to the same row — logging a set re-saves it on
 * every keystroke, and we don't want 40 queue entries for one set.
 */
async function enqueue(
  table: SyncTable,
  row_id: UUID,
  op: "upsert" | "delete",
  payload: Record<string, unknown> | null,
  updated_at: string,
) {
  const existing = await db.sync_queue.where("[table+row_id]").equals([table, row_id]).first();
  if (existing?.seq != null) {
    await db.sync_queue.update(existing.seq, { op, payload, updated_at, tries: 0, last_error: null });
    return;
  }
  await db.sync_queue.add({ table, row_id, op, payload, updated_at, tries: 0, last_error: null });
}

/** Bulk write coming *from* the server — must not re-enqueue. */
export async function applyRemote<T extends { id: UUID; updated_at: string }>(
  table: SyncTable,
  rows: T[],
): Promise<void> {
  if (!rows.length) return;
  const t = db[table] as unknown as Table<T, UUID>;
  await db.transaction("rw", t, async () => {
    for (const row of rows) {
      const local = await t.get(row.id);
      // Last write wins, decided by updated_at.
      if (!local || new Date(row.updated_at) >= new Date(local.updated_at)) {
        await t.put(row);
      }
    }
  });
}

export async function getKV<T>(key: string, fallback: T): Promise<T> {
  const row = await db.kv.get(key);
  return row ? (row.value as T) : fallback;
}

export async function setKV(key: string, value: unknown): Promise<void> {
  await db.kv.put({ key, value });
}
