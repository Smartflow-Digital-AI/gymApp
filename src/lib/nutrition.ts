"use client";

import { db, nowISO, put, remove, uid } from "./db";
import { macroTargets, ageFrom } from "./calc";
import { todayISO } from "./utils";
import type { Food, Meal, MealItem, MealSlot, Profile, UUID } from "./types";
import { macrosFor } from "./openfoodfacts";

export async function logMeal(opts: {
  userId: UUID;
  slot: MealSlot;
  name: string;
  items: MealItem[];
  eatenOn?: string;
}): Promise<Meal> {
  const totals = opts.items.reduce(
    (acc, i) => ({
      kcal: acc.kcal + i.kcal,
      protein_g: acc.protein_g + i.protein_g,
      carbs_g: acc.carbs_g + i.carbs_g,
      fat_g: acc.fat_g + i.fat_g,
    }),
    { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
  );

  return put("meals", {
    id: uid(),
    user_id: opts.userId,
    eaten_on: opts.eatenOn ?? todayISO(),
    slot: opts.slot,
    name: opts.name,
    kcal: Math.round(totals.kcal),
    protein_g: Math.round(totals.protein_g * 10) / 10,
    carbs_g: Math.round(totals.carbs_g * 10) / 10,
    fat_g: Math.round(totals.fat_g * 10) / 10,
    items: opts.items,
    is_favourite_template: false,
    updated_at: nowISO(),
    deleted_at: null,
  });
}

/** Log a food directly, by grams. */
export async function quickLogFood(
  userId: UUID,
  food: Food,
  grams: number,
  slot: MealSlot,
): Promise<Meal> {
  const m = macrosFor(food, grams);
  const item: MealItem = {
    food_id: food.id,
    name: food.brand ? `${food.brand} ${food.name}` : food.name,
    grams,
    ...m,
  };
  // Keep the food in the local catalogue so it's searchable offline next time.
  if (!(await db.foods.get(food.id))) await put("foods", food);
  return logMeal({ userId, slot, name: item.name, items: [item] });
}

/** Save a logged meal as a one-tap favourite. */
export async function favouriteMeal(mealId: UUID, on = true): Promise<void> {
  const meal = await db.meals.get(mealId);
  if (!meal) return;
  await put("meals", { ...meal, is_favourite_template: on });
}

/** Re-log a favourite onto today. */
export async function repeatMeal(templateId: UUID, slot?: MealSlot): Promise<Meal | null> {
  const tpl = await db.meals.get(templateId);
  if (!tpl) return null;
  return put("meals", {
    ...tpl,
    id: uid(),
    eaten_on: todayISO(),
    slot: slot ?? tpl.slot,
    is_favourite_template: false,
    updated_at: nowISO(),
  });
}

export async function deleteMeal(id: UUID): Promise<void> {
  await remove("meals", id);
}

export interface DayTotals {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export function sumMeals(meals: Meal[]): DayTotals {
  return meals.reduce<DayTotals>(
    (acc, m) => ({
      kcal: acc.kcal + m.kcal,
      protein_g: acc.protein_g + m.protein_g,
      carbs_g: acc.carbs_g + m.carbs_g,
      fat_g: acc.fat_g + m.fat_g,
    }),
    { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
  );
}

/**
 * Targets come from the profile if set explicitly, otherwise they're derived
 * from stats + goal + activity, using the latest logged body weight.
 */
export async function resolveTargets(profile: Profile | undefined): Promise<DayTotals & { derived: boolean }> {
  if (!profile) return { kcal: 2500, protein_g: 180, carbs_g: 280, fat_g: 70, derived: true };

  if (profile.target_kcal && profile.target_protein_g) {
    return {
      kcal: profile.target_kcal,
      protein_g: profile.target_protein_g,
      carbs_g: profile.target_carbs_g ?? 0,
      fat_g: profile.target_fat_g ?? 0,
      derived: false,
    };
  }

  const latest = await db.body_metrics.orderBy("measured_on").reverse().first();
  const weightKg = latest?.weight_kg ?? 80;
  const t = macroTargets({
    sex: profile.sex,
    weightKg,
    heightCm: profile.height_cm ?? 175,
    age: ageFrom(profile.birth_date),
    activity: profile.activity_level,
    goal: profile.goal,
  });
  return { kcal: t.kcal, protein_g: t.protein_g, carbs_g: t.carbs_g, fat_g: t.fat_g, derived: true };
}
