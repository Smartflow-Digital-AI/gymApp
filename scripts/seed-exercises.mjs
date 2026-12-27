#!/usr/bin/env node
/**
 * Optional server-side seed.
 *
 * The app seeds its own IndexedDB on first launch, so you do NOT need this to
 * use the app. Run it if you want the exercise library to live in Postgres as
 * shared rows (user_id = null) — useful if you'll ever add a second device and
 * want a single canonical library.
 *
 *   node scripts/seed-exercises.mjs            # built-ins only
 *   node scripts/seed-exercises.mjs --wger     # also pull wger's ~850
 *
 * Requires in .env.local:
 *   NEXT_PUBLIC_SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY   (service role — bypasses RLS to write user_id = null)
 */

import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { createClient } = require("@supabase/supabase-js");

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

/* ------------------------------------------------------------------ env */

async function loadEnv() {
  for (const file of [".env.local", ".env"]) {
    try {
      const text = await readFile(resolve(root, file), "utf8");
      for (const line of text.split("\n")) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (m && !process.env[m[1]]) {
          process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
        }
      }
    } catch {
      /* file not there — fine */
    }
  }
}

await loadEnv();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.\n" +
      "Copy .env.example to .env.local and fill them in (Project Settings → API).",
  );
  process.exit(1);
}

const sb = createClient(url, serviceKey, { auth: { persistSession: false } });

/* -------------------------------------------------------------- helpers */

const slugify = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const nowISO = () => new Date().toISOString();

/* ------------------------------------------------------------ built-ins */

const builtins = JSON.parse(
  await readFile(resolve(root, "src/lib/seed/exercises.json"), "utf8"),
);

/* ----------------------------------------------------------------- wger */

const WGER_MUSCLE = {
  1: "biceps", 2: "shoulders", 3: "forearms", 4: "chest", 5: "triceps",
  6: "abs", 7: "calves", 8: "glutes", 9: "traps", 10: "quads",
  11: "hamstrings", 12: "lats", 13: "back", 14: "obliques", 15: "glutes", 16: "back",
};
const WGER_EQUIPMENT = {
  1: "barbell", 2: "plate", 3: "bodyweight", 4: "other", 5: "machine",
  6: "dumbbell", 7: "kettlebell", 8: "band", 9: "machine", 10: "cable", 42: "machine",
};
const CATEGORY_PATTERN = {
  Abs: "core", Arms: "isolation", Back: "horizontal_pull", Calves: "isolation",
  Chest: "horizontal_push", Legs: "squat", Shoulders: "vertical_push", Cardio: "cardio",
};

const idOf = (v) => (typeof v === "number" ? v : v?.id);

function stripHtml(html) {
  if (!html) return [];
  return html
    .replace(/<\/(p|li|div|br)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .split("\n")
    .map((s) => s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim())
    .filter((s) => s.length > 3)
    .slice(0, 6);
}

async function fetchWger() {
  const out = [];
  let next = "https://wger.de/api/v2/exerciseinfo/?language=2&limit=100&format=json";
  let page = 0;

  while (next && page++ < 20) {
    process.stdout.write(`\r  wger page ${page}…`);
    const res = await fetch(next, { headers: { Accept: "application/json" } });
    if (!res.ok) throw new Error(`wger responded ${res.status}`);
    const json = await res.json();

    for (const raw of json.results ?? []) {
      const translation =
        raw.translations?.find((t) => t.language === 2) ?? raw.translations?.[0];
      const name = (raw.name ?? translation?.name ?? "").trim();
      if (!name) continue;

      const categoryName = typeof raw.category === "object" ? raw.category?.name : "";
      const primary = (raw.muscles ?? []).map(idOf);
      const secondary = (raw.muscles_secondary ?? []).map(idOf);
      const equip = (raw.equipment ?? []).map(idOf);
      const image = raw.images?.find((i) => i.is_main)?.image ?? raw.images?.[0]?.image ?? null;

      out.push({
        name,
        slug: slugify(name),
        primary_muscle: WGER_MUSCLE[primary[0]] ?? "full_body",
        secondary_muscles: [
          ...new Set(secondary.map((i) => WGER_MUSCLE[i]).filter(Boolean)),
        ],
        equipment: WGER_EQUIPMENT[equip[0]] ?? "other",
        movement_pattern: CATEGORY_PATTERN[categoryName] ?? "isolation",
        demo_url: image,
        form_cues: stripHtml(raw.description ?? translation?.description),
        source: "wger",
        external_id: String(raw.uuid ?? raw.id),
      });
    }
    next = json.next ?? "";
  }
  process.stdout.write("\n");
  return out;
}

/* ----------------------------------------------------------------- main */

const useWger = process.argv.includes("--wger");

const rows = [
  ...builtins.map((b) => ({ ...b, source: "builtin", demo_url: null, external_id: null })),
];

if (useWger) {
  console.log("Fetching wger exercise database…");
  try {
    const remote = await fetchWger();
    const seen = new Set(rows.map((r) => r.slug));
    for (const r of remote) {
      if (seen.has(r.slug)) continue;
      seen.add(r.slug);
      rows.push(r);
    }
    console.log(`  +${remote.length} fetched, ${rows.length} total after de-dupe`);
  } catch (err) {
    console.warn(`  wger fetch failed (${err.message}) — seeding built-ins only`);
  }
}

const payload = rows.map((r) => ({
  id: randomUUID(),
  user_id: null,
  name: r.name,
  slug: r.slug,
  primary_muscle: r.primary_muscle,
  secondary_muscles: r.secondary_muscles ?? [],
  equipment: r.equipment,
  movement_pattern: r.movement_pattern,
  demo_url: r.demo_url ?? null,
  form_cues: r.form_cues ?? [],
  is_custom: false,
  source: r.source,
  external_id: r.external_id ?? null,
  updated_at: nowISO(),
  deleted_at: null,
}));

// The unique index is on (coalesce(user_id, zero-uuid), slug), which PostgREST
// can't target with ON CONFLICT, so dedupe against what's already there and
// insert only what's new. Idempotent, and safe to re-run.
const { data: existing, error: readErr } = await sb
  .from("exercises")
  .select("slug")
  .is("user_id", null);

if (readErr) {
  console.error(`Could not read existing library: ${readErr.message}`);
  process.exit(1);
}

const known = new Set((existing ?? []).map((r) => r.slug));
const toInsert = payload.filter((r) => !known.has(r.slug));

console.log(
  `${known.size} already in the shared library, inserting ${toInsert.length} new…`,
);

for (let i = 0; i < toInsert.length; i += 200) {
  const batch = toInsert.slice(i, i + 200);
  const { error } = await sb.from("exercises").insert(batch);
  if (error) {
    console.error(`\n  batch ${i / 200 + 1} failed: ${error.message}`);
    process.exit(1);
  }
  process.stdout.write(`\r  ${Math.min(i + 200, toInsert.length)}/${toInsert.length}`);
}

const { count } = await sb
  .from("exercises")
  .select("id", { count: "exact", head: true })
  .is("user_id", null);

console.log(`\nDone. Shared library now holds ${count ?? "?"} exercises.`);
console.log(
  "Routine templates are installed from inside the app (Routines → Templates), " +
    "because they need to resolve against whichever exercise rows exist on the device.",
);
