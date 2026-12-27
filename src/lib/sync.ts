"use client";

import { applyRemote, db, getKV, setKV, SYNC_TABLES } from "./db";
import { PHOTO_BUCKET, supabase } from "./supabase/client";
import type { SyncTable } from "./types";

/**
 * Sync engine. Local-first with last-write-wins on `updated_at`.
 *
 * push(): drain the outbound queue -> Postgres upsert/delete
 * pull(): fetch rows changed since our per-table cursor -> IndexedDB
 * uploadPendingPhotos(): drain queued WebP blobs -> Supabase Storage
 *
 * Nothing here is allowed to throw into the UI. A failed sync leaves the
 * queue intact and tries again on the next online event.
 */

const CURSOR_KEY = (t: SyncTable) => `cursor:${t}`;
const MAX_TRIES = 6;

export type SyncState = "idle" | "syncing" | "offline" | "error";

let running = false;
const listeners = new Set<(s: SyncState, pending: number) => void>();

export function onSyncChange(fn: (s: SyncState, pending: number) => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

async function emit(state: SyncState) {
  const pending = await db.sync_queue.count();
  listeners.forEach((fn) => fn(state, pending));
}

export async function syncNow(): Promise<void> {
  if (running) return;
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    await emit("offline");
    return;
  }
  running = true;
  await emit("syncing");
  try {
    const { data } = await supabase().auth.getUser();
    if (!data.user) {
      running = false;
      await emit("idle");
      return;
    }
    await push(data.user.id);
    await uploadPendingPhotos(data.user.id);
    await pull();
    await setKV("last_sync_at", new Date().toISOString());
    await emit("idle");
  } catch (err) {
    console.warn("[sync] failed", err);
    await emit("error");
  } finally {
    running = false;
  }
}

/* ------------------------------------------------------------------ */
/* Push                                                                */
/* ------------------------------------------------------------------ */

async function push(userId: string): Promise<void> {
  const items = await db.sync_queue.orderBy("seq").limit(500).toArray();
  if (!items.length) return;

  // Group by table so we can batch upserts.
  const byTable = new Map<SyncTable, typeof items>();
  for (const it of items) {
    if (it.tries >= MAX_TRIES) continue;
    const list = byTable.get(it.table) ?? [];
    list.push(it);
    byTable.set(it.table, list);
  }

  const sb = supabase();

  for (const [table, list] of byTable) {
    const upserts = list.filter((i) => i.op === "upsert" && i.payload);
    const deletes = list.filter((i) => i.op === "delete");

    if (upserts.length) {
      const rows = upserts.map((i) => stripLocal({ ...i.payload!, ...ownerFor(table, userId) }));
      const { error } = await sb.from(table).upsert(rows, { onConflict: "id" });
      if (error) {
        await markFailed(upserts.map((i) => i.seq!), error.message);
      } else {
        await db.sync_queue.bulkDelete(upserts.map((i) => i.seq!));
      }
    }

    if (deletes.length) {
      const { error } = await sb
        .from(table)
        .delete()
        .in("id", deletes.map((i) => i.row_id));
      if (error) {
        await markFailed(deletes.map((i) => i.seq!), error.message);
      } else {
        await db.sync_queue.bulkDelete(deletes.map((i) => i.seq!));
      }
    }
  }
}

/** user_id is set server-side by RLS defaults for some tables; set it where the column exists. */
function ownerFor(table: SyncTable, userId: string): Record<string, string> {
  if (table === "profiles") return { id: userId };
  if (table === "routine_exercises") return {}; // owned via routine_id
  return { user_id: userId };
}

/** Drop any local-only keys before they reach Postgres. */
function stripLocal(row: Record<string, unknown>): Record<string, unknown> {
  const { _localBlob, seq, ...rest } = row as Record<string, unknown> & { seq?: number };
  void _localBlob;
  void seq;
  return rest;
}

async function markFailed(seqs: number[], message: string) {
  await db.transaction("rw", db.sync_queue, async () => {
    for (const seq of seqs) {
      const row = await db.sync_queue.get(seq);
      if (!row) continue;
      await db.sync_queue.update(seq, { tries: row.tries + 1, last_error: message });
    }
  });
}

/* ------------------------------------------------------------------ */
/* Pull                                                                */
/* ------------------------------------------------------------------ */

async function pull(): Promise<void> {
  const sb = supabase();
  for (const table of SYNC_TABLES) {
    const cursor = await getKV<string>(CURSOR_KEY(table), "1970-01-01T00:00:00.000Z");
    const { data, error } = await sb
      .from(table)
      .select("*")
      .gt("updated_at", cursor)
      .order("updated_at", { ascending: true })
      .limit(1000);

    if (error) {
      console.warn(`[sync] pull ${table}`, error.message);
      continue;
    }
    if (!data?.length) continue;

    await applyRemote(table, data as { id: string; updated_at: string }[]);
    await setKV(CURSOR_KEY(table), data[data.length - 1].updated_at);
  }
}

/* ------------------------------------------------------------------ */
/* Photos                                                              */
/* ------------------------------------------------------------------ */

/**
 * Progress photos are compressed to WebP on the device and parked in
 * IndexedDB. If the gym has no signal they just wait here.
 */
async function uploadPendingPhotos(userId: string): Promise<void> {
  const pending = await db.photo_blobs.toArray();
  if (!pending.length) return;
  const sb = supabase();

  for (const item of pending) {
    const path = item.storage_path.startsWith(`${userId}/`)
      ? item.storage_path
      : `${userId}/${item.storage_path}`;

    const { error } = await sb.storage.from(PHOTO_BUCKET).upload(path, item.blob, {
      contentType: "image/webp",
      upsert: true,
    });
    if (error) {
      console.warn("[sync] photo upload failed", error.message);
      continue;
    }
    await db.photo_blobs.delete(item.photo_id);
  }
}

/** Signed URL for displaying a stored photo (bucket is private). */
export async function photoUrl(storagePath: string, expiresIn = 3600): Promise<string | null> {
  // Offline: serve straight from the local blob if we still have it.
  const local = await db.photo_blobs.where("storage_path").equals(storagePath).first();
  if (local) return URL.createObjectURL(local.blob);

  try {
    const { data } = await supabase().storage.from(PHOTO_BUCKET).createSignedUrl(storagePath, expiresIn);
    return data?.signedUrl ?? null;
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Lifecycle                                                           */
/* ------------------------------------------------------------------ */

let wired = false;

/** Called once from the app shell. */
export function startSyncLoop(): () => void {
  if (wired) return () => {};
  wired = true;

  const onOnline = () => void syncNow();
  const onVisible = () => {
    if (document.visibilityState === "visible") void syncNow();
  };

  window.addEventListener("online", onOnline);
  document.addEventListener("visibilitychange", onVisible);
  const interval = window.setInterval(() => void syncNow(), 5 * 60 * 1000);
  void syncNow();

  return () => {
    window.removeEventListener("online", onOnline);
    document.removeEventListener("visibilitychange", onVisible);
    window.clearInterval(interval);
    wired = false;
  };
}
