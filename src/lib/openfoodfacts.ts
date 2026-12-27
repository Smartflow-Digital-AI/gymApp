"use client";

import { nowISO, uid } from "./db";
import type { Food } from "./types";

/**
 * Open Food Facts — free, no key, and it genuinely has South African
 * products (Woolworths, PnP, Clover, Future Life).
 * Docs: https://openfoodfacts.github.io/openfoodfacts-server/api/
 */

const BASE = "https://world.openfoodfacts.org";
const UA = "GymTracker/1.0 (personal single-user PWA)";

interface OffNutriments {
  "energy-kcal_100g"?: number;
  energy_100g?: number;
  proteins_100g?: number;
  carbohydrates_100g?: number;
  fat_100g?: number;
}

interface OffProduct {
  code?: string;
  product_name?: string;
  product_name_en?: string;
  brands?: string;
  serving_quantity?: number | string;
  serving_size?: string;
  nutriments?: OffNutriments;
  image_front_small_url?: string;
}

function kcal(n: OffNutriments | undefined): number {
  if (!n) return 0;
  if (n["energy-kcal_100g"] != null) return Math.round(n["energy-kcal_100g"]);
  if (n.energy_100g != null) return Math.round(n.energy_100g / 4.184); // kJ -> kcal
  return 0;
}

function toFood(p: OffProduct): Food | null {
  const name = (p.product_name_en || p.product_name || "").trim();
  if (!name) return null;
  const n = p.nutriments;
  const energy = kcal(n);
  // Reject products with no usable macros — they're noise in search results.
  if (!energy && !n?.proteins_100g) return null;

  const servingRaw = p.serving_quantity;
  const serving =
    typeof servingRaw === "number"
      ? servingRaw
      : servingRaw
        ? parseFloat(String(servingRaw)) || 100
        : 100;

  return {
    id: uid(),
    user_id: null,
    name,
    brand: p.brands?.split(",")[0]?.trim() || null,
    barcode: p.code ?? null,
    serving_size_g: serving,
    serving_label: p.serving_size ?? null,
    kcal_per_100g: energy,
    protein_per_100g: round1(n?.proteins_100g),
    carbs_per_100g: round1(n?.carbohydrates_100g),
    fat_per_100g: round1(n?.fat_100g),
    source: "off",
    is_favourite: false,
    updated_at: nowISO(),
  };
}

function round1(v: number | undefined): number {
  return Math.round((v ?? 0) * 10) / 10;
}

const FIELDS =
  "code,product_name,product_name_en,brands,serving_quantity,serving_size,nutriments,image_front_small_url";

/** Barcode scan -> one product. */
export async function lookupBarcode(barcode: string): Promise<Food | null> {
  const res = await fetch(`${BASE}/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${FIELDS}`, {
    headers: { "User-Agent": UA, Accept: "application/json" },
  });
  if (!res.ok) return null;
  const json = (await res.json()) as { status?: number; product?: OffProduct };
  if (json.status !== 1 || !json.product) return null;
  return toFood({ ...json.product, code: barcode });
}

/** Text search. Biased to South Africa, falls back to world. */
export async function searchFoods(query: string, limit = 20): Promise<Food[]> {
  if (query.trim().length < 2) return [];
  const url =
    `${BASE}/cgi/search.pl?search_terms=${encodeURIComponent(query)}` +
    `&search_simple=1&action=process&json=1&page_size=${limit}` +
    `&tagtype_0=countries&tag_contains_0=contains&tag_0=south-africa&fields=${FIELDS}`;

  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" } });
  if (!res.ok) return [];
  const json = (await res.json()) as { products?: OffProduct[] };
  let foods = (json.products ?? []).map(toFood).filter(Boolean) as Food[];

  // Nothing local? Widen to the world index.
  if (foods.length < 3) {
    const wide = await fetch(
      `${BASE}/cgi/search.pl?search_terms=${encodeURIComponent(query)}&search_simple=1&action=process&json=1&page_size=${limit}&fields=${FIELDS}`,
      { headers: { "User-Agent": UA, Accept: "application/json" } },
    );
    if (wide.ok) {
      const wideJson = (await wide.json()) as { products?: OffProduct[] };
      const extra = (wideJson.products ?? []).map(toFood).filter(Boolean) as Food[];
      const seen = new Set(foods.map((f) => f.barcode));
      foods = [...foods, ...extra.filter((f) => !seen.has(f.barcode))];
    }
  }
  return foods.slice(0, limit);
}

/** Macros for an arbitrary gram amount. */
export function macrosFor(food: Food, grams: number) {
  const k = grams / 100;
  return {
    kcal: Math.round(food.kcal_per_100g * k),
    protein_g: Math.round(food.protein_per_100g * k * 10) / 10,
    carbs_g: Math.round(food.carbs_per_100g * k * 10) / 10,
    fat_g: Math.round(food.fat_per_100g * k * 10) / 10,
  };
}
