"use client";

import { db, nowISO, uid } from "./db";
import { slugify } from "./utils";
import type { Equipment, Exercise, MovementPattern, MuscleGroup } from "./types";
import { BUILTIN_EXERCISES } from "./seed/exercises";

/**
 * Exercise library seeding.
 *
 * Primary source: wger (/api/v2/exerciseinfo/) — free, no key, CC-BY-SA.
 * Optional: ExerciseDB via RapidAPI (better GIFs) if you add a key.
 * Fallback: ~90 hand-curated compound + isolation movements that ship in the
 * bundle, so the app is usable on first launch with no network at all.
 *
 * wger has reorganised its serializers a couple of times, so the mapper below
 * accepts both the flat shape and the newer `translations[]` shape.
 */

const WGER_BASE = "https://wger.de/api/v2";
const ENGLISH = 2; // wger language id

/** wger muscle id -> our MuscleGroup. */
const WGER_MUSCLE: Record<number, MuscleGroup> = {
  1: "biceps",
  2: "shoulders", // Anterior deltoid
  3: "forearms",
  4: "chest",
  5: "triceps",
  6: "abs",
  7: "calves",
  8: "glutes",
  9: "traps",
  10: "quads",
  11: "hamstrings",
  12: "lats",
  13: "back", // Erector spinae
  14: "obliques",
  15: "glutes",
  16: "back",
};

/** wger equipment id -> our Equipment. */
const WGER_EQUIPMENT: Record<number, Equipment> = {
  1: "barbell",
  2: "plate",
  3: "bodyweight", // "none (bodyweight exercise)"
  4: "other", // bench
  5: "machine", // incline bench
  6: "dumbbell",
  7: "kettlebell",
  8: "band",
  9: "machine",
  10: "cable",
  42: "machine",
};

/** wger category name -> movement pattern, best-effort. */
const CATEGORY_PATTERN: Record<string, MovementPattern> = {
  Abs: "core",
  Arms: "isolation",
  Back: "horizontal_pull",
  Calves: "isolation",
  Chest: "horizontal_push",
  Legs: "squat",
  Shoulders: "vertical_push",
  Cardio: "cardio",
};

interface WgerTranslation {
  language: number;
  name?: string;
  description?: string;
}

interface WgerExerciseInfo {
  id: number;
  uuid?: string;
  name?: string;
  description?: string;
  translations?: WgerTranslation[];
  category?: { id: number; name: string } | number;
  muscles?: ({ id: number } | number)[];
  muscles_secondary?: ({ id: number } | number)[];
  equipment?: ({ id: number } | number)[];
  images?: { image: string; is_main?: boolean }[];
  videos?: { video: string }[];
}

function idOf(v: { id: number } | number): number {
  return typeof v === "number" ? v : v.id;
}

function stripHtml(html: string | undefined): string[] {
  if (!html) return [];
  return html
    .replace(/<\/(p|li|div|br)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .split("\n")
    .map((s) => s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim())
    .filter((s) => s.length > 3)
    .slice(0, 6);
}

function mapWger(raw: WgerExerciseInfo): Exercise | null {
  const translation =
    raw.translations?.find((t) => t.language === ENGLISH) ?? raw.translations?.[0];
  const name = (raw.name ?? translation?.name ?? "").trim();
  if (!name) return null;

  const primaryIds = (raw.muscles ?? []).map(idOf);
  const secondaryIds = (raw.muscles_secondary ?? []).map(idOf);
  const equipIds = (raw.equipment ?? []).map(idOf);
  const categoryName =
    typeof raw.category === "object" && raw.category ? raw.category.name : "";

  const mainImage =
    raw.images?.find((i) => i.is_main)?.image ?? raw.images?.[0]?.image ?? null;

  return {
    id: uid(),
    user_id: null,
    name,
    slug: slugify(name),
    primary_muscle: WGER_MUSCLE[primaryIds[0]] ?? guessMuscle(categoryName),
    secondary_muscles: Array.from(
      new Set(secondaryIds.map((i) => WGER_MUSCLE[i]).filter(Boolean) as MuscleGroup[]),
    ),
    equipment: WGER_EQUIPMENT[equipIds[0]] ?? "other",
    movement_pattern: CATEGORY_PATTERN[categoryName] ?? "isolation",
    demo_url: mainImage,
    form_cues: stripHtml(raw.description ?? translation?.description),
    is_custom: false,
    source: "wger",
    external_id: String(raw.uuid ?? raw.id),
    updated_at: nowISO(),
    deleted_at: null,
  };
}

function guessMuscle(category: string): MuscleGroup {
  const map: Record<string, MuscleGroup> = {
    Abs: "abs",
    Arms: "biceps",
    Back: "back",
    Calves: "calves",
    Chest: "chest",
    Legs: "quads",
    Shoulders: "shoulders",
    Cardio: "full_body",
  };
  return map[category] ?? "full_body";
}

/** Fetch every English exercise from wger, following pagination. */
async function fetchWger(signal?: AbortSignal): Promise<Exercise[]> {
  const out: Exercise[] = [];
  let url = `${WGER_BASE}/exerciseinfo/?language=${ENGLISH}&limit=100&format=json`;
  let guard = 0;

  while (url && guard++ < 20) {
    const res = await fetch(url, { signal, headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`wger ${res.status}`);
    const json = (await res.json()) as { results: WgerExerciseInfo[]; next: string | null };
    for (const raw of json.results ?? []) {
      const mapped = mapWger(raw);
      if (mapped) out.push(mapped);
    }
    url = json.next ?? "";
  }
  return out;
}

interface ExerciseDbItem {
  id: string;
  name: string;
  bodyPart: string;
  target: string;
  secondaryMuscles?: string[];
  equipment: string;
  gifUrl: string;
  instructions?: string[];
}

const EDB_TARGET: Record<string, MuscleGroup> = {
  abs: "abs",
  biceps: "biceps",
  calves: "calves",
  delts: "shoulders",
  forearms: "forearms",
  glutes: "glutes",
  hamstrings: "hamstrings",
  lats: "lats",
  "levator scapulae": "neck",
  pectorals: "chest",
  quads: "quads",
  serratus_anterior: "chest",
  spine: "back",
  traps: "traps",
  triceps: "triceps",
  adductors: "quads",
  abductors: "glutes",
  cardiovascular_system: "full_body",
};

const EDB_EQUIP: Record<string, Equipment> = {
  barbell: "barbell",
  dumbbell: "dumbbell",
  cable: "cable",
  "body weight": "bodyweight",
  "leverage machine": "machine",
  "smith machine": "smith",
  kettlebell: "kettlebell",
  band: "band",
  "resistance band": "band",
  "olympic barbell": "barbell",
  "ez barbell": "barbell",
  "weighted": "plate",
  "sled machine": "machine",
};

async function fetchExerciseDb(apiKey: string, signal?: AbortSignal): Promise<Exercise[]> {
  const res = await fetch("https://exercisedb.p.rapidapi.com/exercises?limit=1500", {
    signal,
    headers: {
      "X-RapidAPI-Key": apiKey,
      "X-RapidAPI-Host": "exercisedb.p.rapidapi.com",
    },
  });
  if (!res.ok) throw new Error(`exercisedb ${res.status}`);
  const items = (await res.json()) as ExerciseDbItem[];

  return items.map((i) => ({
    id: uid(),
    user_id: null,
    name: i.name.replace(/\b\w/g, (c) => c.toUpperCase()),
    slug: slugify(i.name),
    primary_muscle: EDB_TARGET[i.target] ?? "full_body",
    secondary_muscles: Array.from(
      new Set((i.secondaryMuscles ?? []).map((m) => EDB_TARGET[m]).filter(Boolean) as MuscleGroup[]),
    ),
    equipment: EDB_EQUIP[i.equipment] ?? "other",
    movement_pattern: "isolation" as MovementPattern,
    demo_url: i.gifUrl,
    form_cues: (i.instructions ?? []).slice(0, 6),
    is_custom: false,
    source: "exercisedb" as const,
    external_id: i.id,
    updated_at: nowISO(),
    deleted_at: null,
  }));
}

/**
 * Called once on first launch. Writes straight to Dexie (bypassing the sync
 * queue) because the library is public reference data — pushing 800 rows to
 * Postgres per device is pointless.
 */
export async function seedExerciseLibrary(
  onProgress?: (msg: string) => void,
): Promise<{ count: number; source: string }> {
  const existing = await db.exercises.count();
  if (existing > 50) return { count: existing, source: "cache" };

  // Always lay down the built-ins first, so there is never an empty library.
  if (existing === 0) {
    onProgress?.("Loading built-in exercises…");
    await db.exercises.bulkPut(BUILTIN_EXERCISES.map(hydrateBuiltin));
  }

  const source = process.env.NEXT_PUBLIC_EXERCISE_SOURCE ?? "wger";
  const rapidKey = process.env.EXERCISEDB_RAPIDAPI_KEY;

  try {
    onProgress?.(`Fetching exercise database (${source})…`);
    const remote =
      source === "exercisedb" && rapidKey
        ? await fetchExerciseDb(rapidKey)
        : await fetchWger();

    if (remote.length) {
      // De-dupe against built-ins by slug — keep ours (better form cues), take
      // the remote demo GIF.
      const bySlug = new Map((await db.exercises.toArray()).map((e) => [e.slug, e]));
      const toAdd: Exercise[] = [];
      for (const r of remote) {
        const mine = bySlug.get(r.slug);
        if (mine) {
          if (!mine.demo_url && r.demo_url) {
            await db.exercises.update(mine.id, { demo_url: r.demo_url });
          }
          continue;
        }
        toAdd.push(r);
        bySlug.set(r.slug, r);
      }
      await db.exercises.bulkPut(toAdd);
      onProgress?.(`Loaded ${toAdd.length} exercises`);
    }
  } catch (err) {
    console.warn("[exercises] remote seed failed, using built-ins", err);
    onProgress?.("Offline — using built-in library");
  }

  const count = await db.exercises.count();
  return { count, source };
}

function hydrateBuiltin(e: Omit<Exercise, "id" | "updated_at" | "deleted_at" | "user_id">): Exercise {
  return {
    ...e,
    id: uid(),
    user_id: null,
    updated_at: nowISO(),
    deleted_at: null,
  };
}
