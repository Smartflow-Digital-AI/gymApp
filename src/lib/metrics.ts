"use client";

import { db, nowISO, put, uid } from "./db";
import { todayISO } from "./utils";
import type { BodyMetric, UUID } from "./types";

/**
 * Body weight and measurements. One row per day — logging twice just updates
 * the day's row rather than making the trend line lumpy.
 */
export async function logBodyMetric(
  userId: UUID,
  patch: Partial<Omit<BodyMetric, "id" | "user_id" | "updated_at">>,
  date = todayISO(),
): Promise<BodyMetric> {
  const existing = await db.body_metrics.where("measured_on").equals(date).first();

  if (existing) {
    return put("body_metrics", { ...existing, ...patch, measured_on: date });
  }

  return put("body_metrics", {
    id: uid(),
    user_id: userId,
    measured_on: date,
    weight_kg: null,
    body_fat_pct: null,
    chest_cm: null,
    waist_cm: null,
    arm_cm: null,
    thigh_cm: null,
    shoulder_cm: null,
    notes: null,
    updated_at: nowISO(),
    ...patch,
  });
}

export const MEASUREMENT_FIELDS = [
  { key: "chest_cm", label: "Chest" },
  { key: "waist_cm", label: "Waist" },
  { key: "arm_cm", label: "Arms" },
  { key: "thigh_cm", label: "Thighs" },
  { key: "shoulder_cm", label: "Shoulders" },
] as const;

export type MeasurementKey = (typeof MEASUREMENT_FIELDS)[number]["key"];
