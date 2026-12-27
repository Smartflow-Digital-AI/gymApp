"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { db, nowISO, put } from "@/lib/db";
import type { Profile, UUID } from "@/lib/types";

export function useProfile() {
  return useLiveQuery(() => db.profiles.toCollection().first(), [], undefined);
}

export function defaultProfile(userId: UUID): Profile {
  return {
    id: userId,
    display_name: null,
    sex: "male",
    birth_date: null,
    height_cm: 175,
    weight_unit: "kg",
    activity_level: "moderate",
    goal: "maintain",
    target_kcal: null,
    target_protein_g: null,
    target_carbs_g: null,
    target_fat_g: null,
    default_rest_seconds: 120,
    photo_reminder_days: 14,
    last_photo_prompt_on: null,
    updated_at: nowISO(),
  };
}

export async function ensureProfile(userId: UUID): Promise<Profile> {
  const existing = await db.profiles.get(userId);
  if (existing) return existing;
  const any = await db.profiles.toCollection().first();
  if (any) return any;
  return put("profiles", defaultProfile(userId));
}

export async function saveProfile(profile: Profile, patch: Partial<Profile>): Promise<void> {
  await put("profiles", { ...profile, ...patch });
}
