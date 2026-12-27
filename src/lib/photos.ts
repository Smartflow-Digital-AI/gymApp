"use client";

import { db, nowISO, put, remove, uid } from "./db";
import { compressToWebP } from "./images";
import { addDaysISO, todayISO } from "./utils";
import type { PhotoPose, ProgressPhoto, UUID } from "./types";

/**
 * Progress photos: compress on device -> park the blob in IndexedDB ->
 * the sync engine uploads to Supabase Storage when there's signal.
 */
export async function savePhoto(
  userId: UUID,
  file: File | Blob,
  pose: PhotoPose,
  takenOn = todayISO(),
): Promise<ProgressPhoto> {
  const { blob, width, height, bytes } = await compressToWebP(file);

  const id = uid();
  const storage_path = `${userId}/${takenOn}/${pose}-${id}.webp`;

  const row: ProgressPhoto = {
    id,
    user_id: userId,
    taken_on: takenOn,
    pose,
    storage_path,
    width,
    height,
    bytes,
    updated_at: nowISO(),
    deleted_at: null,
  };

  await db.photo_blobs.put({ photo_id: id, blob, storage_path });
  return put("progress_photos", row);
}

export async function deletePhoto(id: UUID): Promise<void> {
  await db.photo_blobs.delete(id);
  await remove("progress_photos", id);
}

/** Dates that have at least one photo, newest first. */
export async function photoDates(): Promise<string[]> {
  const rows = await db.progress_photos.filter((p) => !p.deleted_at).toArray();
  return Array.from(new Set(rows.map((r) => r.taken_on))).sort().reverse();
}

export async function photosOn(date: string): Promise<ProgressPhoto[]> {
  return db.progress_photos
    .where("taken_on")
    .equals(date)
    .filter((p) => !p.deleted_at)
    .toArray();
}

/** When is the next photo due? */
export async function nextPhotoDue(everyDays = 14): Promise<{ due: string; overdueDays: number }> {
  const dates = await photoDates();
  if (!dates.length) return { due: todayISO(), overdueDays: 0 };
  const due = addDaysISO(dates[0], everyDays);
  const overdueDays = Math.max(
    0,
    Math.round((Date.now() - new Date(due + "T00:00:00").getTime()) / 86400000),
  );
  return { due, overdueDays };
}

export const POSES: PhotoPose[] = ["front", "side", "back"];
