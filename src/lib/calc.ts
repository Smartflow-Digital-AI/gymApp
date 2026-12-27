import type {
  ActivityLevel,
  BodyMetric,
  Goal,
  MuscleGroup,
  Sex,
  WorkoutSet,
} from "./types";

/* ------------------------------------------------------------------ */
/* Strength                                                            */
/* ------------------------------------------------------------------ */

/**
 * Epley estimated 1RM. Capped at 12 reps — beyond that the formula
 * drifts badly and a 20-rep set tells you about endurance, not max.
 */
export function estimate1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  const r = Math.min(reps, 12);
  return Math.round(weightKg * (1 + r / 30) * 10) / 10;
}

export function setVolume(s: Pick<WorkoutSet, "weight_kg" | "reps" | "set_type">): number {
  if (s.set_type === "warmup") return 0;
  return s.weight_kg * s.reps;
}

/** Working sets only — warmups don't count toward weekly volume. */
export function workingSets(sets: WorkoutSet[]): WorkoutSet[] {
  return sets.filter((s) => s.is_complete && s.set_type !== "warmup");
}

/**
 * Weekly set count per muscle group. Secondary muscles count as half a set,
 * which is the convention most hypertrophy programming uses.
 */
export function volumeByMuscle(
  sets: WorkoutSet[],
  exerciseMuscles: Map<string, { primary: MuscleGroup; secondary: MuscleGroup[] }>,
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of workingSets(sets)) {
    const m = exerciseMuscles.get(s.exercise_id);
    if (!m) continue;
    out[m.primary] = (out[m.primary] ?? 0) + 1;
    for (const sec of m.secondary) out[sec] = (out[sec] ?? 0) + 0.5;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Body weight trend                                                   */
/* ------------------------------------------------------------------ */

/**
 * Weekly moving average. Daily body weight is mostly water and food
 * timing — the 7-day mean is the only line worth looking at.
 */
export function weightTrend(
  metrics: BodyMetric[],
  window = 7,
): { date: string; raw: number | null; trend: number | null }[] {
  const points = metrics
    .filter((m) => m.weight_kg != null)
    .sort((a, b) => a.measured_on.localeCompare(b.measured_on));
  if (!points.length) return [];

  return points.map((p, i) => {
    const from = Math.max(0, i - window + 1);
    const slice = points.slice(from, i + 1);
    const mean = slice.reduce((acc, s) => acc + (s.weight_kg as number), 0) / slice.length;
    return {
      date: p.measured_on,
      raw: p.weight_kg as number,
      trend: Math.round(mean * 100) / 100,
    };
  });
}

/** kg/week, from a least-squares fit over the trend line. */
export function weeklyRateKg(trend: { date: string; trend: number | null }[]): number | null {
  const pts = trend.filter((t) => t.trend != null);
  if (pts.length < 4) return null;
  const t0 = new Date(pts[0].date + "T00:00:00").getTime();
  const xs = pts.map((p) => (new Date(p.date + "T00:00:00").getTime() - t0) / 86400000);
  const ys = pts.map((p) => p.trend as number);
  const n = xs.length;
  const sx = xs.reduce((a, b) => a + b, 0);
  const sy = ys.reduce((a, b) => a + b, 0);
  const sxy = xs.reduce((a, x, i) => a + x * ys[i], 0);
  const sxx = xs.reduce((a, x) => a + x * x, 0);
  const denom = n * sxx - sx * sx;
  if (denom === 0) return null;
  const slopePerDay = (n * sxy - sx * sy) / denom;
  return Math.round(slopePerDay * 7 * 100) / 100;
}

/* ------------------------------------------------------------------ */
/* Nutrition                                                           */
/* ------------------------------------------------------------------ */

const ACTIVITY_FACTOR: Record<ActivityLevel, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

/** Mifflin–St Jeor. */
export function bmr(sex: Sex, weightKg: number, heightCm: number, age: number): number {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return Math.round(sex === "male" ? base + 5 : base - 161);
}

export function tdee(sex: Sex, weightKg: number, heightCm: number, age: number, activity: ActivityLevel): number {
  return Math.round(bmr(sex, weightKg, heightCm, age) * ACTIVITY_FACTOR[activity]);
}

export interface MacroTargets {
  kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  tdee: number;
}

/**
 * Protein first (2.0 g/kg — enough for a lean bulk or an aggressive cut),
 * fat at 25% of calories for hormones, carbs get whatever's left.
 */
export function macroTargets(opts: {
  sex: Sex;
  weightKg: number;
  heightCm: number;
  age: number;
  activity: ActivityLevel;
  goal: Goal;
}): MacroTargets {
  const maintenance = tdee(opts.sex, opts.weightKg, opts.heightCm, opts.age, opts.activity);
  const adjust = opts.goal === "cut" ? -0.18 : opts.goal === "bulk" ? 0.1 : 0;
  const kcal = Math.round((maintenance * (1 + adjust)) / 10) * 10;

  const protein_g = Math.round(opts.weightKg * 2.0);
  const fat_g = Math.round((kcal * 0.25) / 9);
  const carbs_g = Math.max(0, Math.round((kcal - protein_g * 4 - fat_g * 9) / 4));

  return { kcal, protein_g, carbs_g, fat_g, tdee: maintenance };
}

export function ageFrom(birthDate: string | null): number {
  if (!birthDate) return 30;
  const b = new Date(birthDate + "T00:00:00");
  const diff = Date.now() - b.getTime();
  return Math.max(14, Math.floor(diff / (365.25 * 86400000)));
}

/* ------------------------------------------------------------------ */
/* Streaks                                                             */
/* ------------------------------------------------------------------ */

/**
 * Consecutive weeks with at least `perWeek` finished workouts.
 * A day streak punishes rest days, which is backwards for lifting.
 */
export function weekStreak(finishedDates: string[], perWeek = 3): number {
  if (!finishedDates.length) return 0;
  const weeks = new Map<string, number>();
  for (const d of finishedDates) {
    const key = weekKey(d);
    weeks.set(key, (weeks.get(key) ?? 0) + 1);
  }
  let streak = 0;
  const cursor = new Date();
  // Don't break the streak on the current, unfinished week.
  if ((weeks.get(weekKey(cursor.toISOString().slice(0, 10))) ?? 0) >= perWeek) streak++;
  cursor.setDate(cursor.getDate() - 7);
  while ((weeks.get(weekKey(cursor.toISOString().slice(0, 10))) ?? 0) >= perWeek) {
    streak++;
    cursor.setDate(cursor.getDate() - 7);
  }
  return streak;
}

export function weekKey(iso: string): string {
  const d = new Date(iso + "T00:00:00");
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - day);
  return d.toISOString().slice(0, 10);
}

export function startOfWeekISO(d = new Date()): string {
  const copy = new Date(d);
  const day = (copy.getDay() + 6) % 7;
  copy.setDate(copy.getDate() - day);
  copy.setHours(0, 0, 0, 0);
  return copy.toISOString().slice(0, 10);
}
