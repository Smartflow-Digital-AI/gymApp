/**
 * Starter routine templates. Exercises are referenced by slug and resolved
 * against the library at install time, so these survive a library reseed.
 *
 * `superset` groups exercises that are performed back-to-back.
 */

export interface TemplateExercise {
  slug: string;
  sets: number;
  reps: [number, number];
  rpe?: number;
  rest: number;
  superset?: number;
  notes?: string;
}

export interface RoutineTemplate {
  key: string;
  name: string;
  /** 0 = Sunday … 6 = Saturday */
  days: number[];
  description: string;
  exercises: TemplateExercise[];
}

export interface ProgramTemplate {
  key: string;
  name: string;
  blurb: string;
  daysPerWeek: number;
  routines: RoutineTemplate[];
}

export const PROGRAM_TEMPLATES: ProgramTemplate[] = [
  /* ------------------------------------------------------------ */
  {
    key: "ppl6",
    name: "Push / Pull / Legs — 6 day",
    blurb: "The highest-frequency split that still lets you recover. Each muscle twice a week.",
    daysPerWeek: 6,
    routines: [
      {
        key: "ppl6-push-a",
        name: "Push A (heavy)",
        days: [1],
        description: "Chest-led. Bench is the lift that matters.",
        exercises: [
          { slug: "barbell-bench-press", sets: 4, reps: [5, 6], rpe: 8, rest: 180 },
          { slug: "seated-dumbbell-shoulder-press", sets: 3, reps: [8, 10], rest: 120 },
          { slug: "incline-dumbbell-press", sets: 3, reps: [10, 12], rest: 90 },
          { slug: "lateral-raise", sets: 3, reps: [12, 15], rest: 60, superset: 1 },
          { slug: "triceps-pushdown", sets: 3, reps: [12, 15], rest: 60, superset: 1 },
        ],
      },
      {
        key: "ppl6-pull-a",
        name: "Pull A (heavy)",
        days: [2],
        description: "Row-led. Deadlift here if you're not squatting heavy on Legs A.",
        exercises: [
          { slug: "barbell-row", sets: 4, reps: [6, 8], rpe: 8, rest: 180 },
          { slug: "pull-up", sets: 3, reps: [6, 10], rest: 150, notes: "Add weight once you hit 10" },
          { slug: "seated-cable-row", sets: 3, reps: [10, 12], rest: 90 },
          { slug: "face-pull", sets: 3, reps: [15, 20], rest: 60, superset: 1 },
          { slug: "barbell-curl", sets: 3, reps: [8, 12], rest: 60, superset: 1 },
        ],
      },
      {
        key: "ppl6-legs-a",
        name: "Legs A (squat)",
        days: [3],
        description: "Quad-dominant.",
        exercises: [
          { slug: "back-squat", sets: 4, reps: [5, 6], rpe: 8, rest: 210 },
          { slug: "romanian-deadlift", sets: 3, reps: [8, 10], rest: 150 },
          { slug: "leg-press", sets: 3, reps: [12, 15], rest: 120 },
          { slug: "lying-leg-curl", sets: 3, reps: [12, 15], rest: 75 },
          { slug: "standing-calf-raise", sets: 4, reps: [10, 15], rest: 60 },
        ],
      },
      {
        key: "ppl6-push-b",
        name: "Push B (volume)",
        days: [4],
        description: "Shoulder-led, lighter and higher rep.",
        exercises: [
          { slug: "overhead-press", sets: 4, reps: [6, 8], rpe: 8, rest: 150 },
          { slug: "incline-barbell-bench-press", sets: 3, reps: [8, 10], rest: 120 },
          { slug: "cable-fly", sets: 3, reps: [12, 15], rest: 75 },
          { slug: "cable-lateral-raise", sets: 4, reps: [15, 20], rest: 45 },
          { slug: "overhead-cable-extension", sets: 3, reps: [12, 15], rest: 60 },
        ],
      },
      {
        key: "ppl6-pull-b",
        name: "Pull B (volume)",
        days: [5],
        description: "Vertical-pull led.",
        exercises: [
          { slug: "deadlift", sets: 3, reps: [3, 5], rpe: 8, rest: 240 },
          { slug: "lat-pulldown", sets: 4, reps: [10, 12], rest: 90 },
          { slug: "dumbbell-row", sets: 3, reps: [10, 12], rest: 90 },
          { slug: "rear-delt-fly", sets: 3, reps: [15, 20], rest: 45, superset: 1 },
          { slug: "hammer-curl", sets: 3, reps: [10, 12], rest: 60, superset: 1 },
        ],
      },
      {
        key: "ppl6-legs-b",
        name: "Legs B (hinge)",
        days: [6],
        description: "Posterior-chain dominant.",
        exercises: [
          { slug: "front-squat", sets: 3, reps: [6, 8], rest: 180 },
          { slug: "hip-thrust", sets: 4, reps: [8, 12], rest: 120 },
          { slug: "bulgarian-split-squat", sets: 3, reps: [10, 12], rest: 90, notes: "Per leg" },
          { slug: "seated-leg-curl", sets: 3, reps: [12, 15], rest: 75 },
          { slug: "seated-calf-raise", sets: 4, reps: [12, 20], rest: 45 },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------ */
  {
    key: "upper-lower",
    name: "Upper / Lower — 4 day",
    blurb: "The best strength-to-time ratio there is. Mon/Tue/Thu/Fri and you're done.",
    daysPerWeek: 4,
    routines: [
      {
        key: "ul-upper-1",
        name: "Upper (strength)",
        days: [1],
        description: "Heavy horizontal press + row.",
        exercises: [
          { slug: "barbell-bench-press", sets: 4, reps: [4, 6], rpe: 8, rest: 210 },
          { slug: "barbell-row", sets: 4, reps: [6, 8], rest: 180 },
          { slug: "overhead-press", sets: 3, reps: [6, 8], rest: 150 },
          { slug: "lat-pulldown", sets: 3, reps: [10, 12], rest: 90 },
          { slug: "lateral-raise", sets: 3, reps: [12, 15], rest: 45, superset: 1 },
          { slug: "barbell-curl", sets: 3, reps: [8, 12], rest: 45, superset: 1 },
        ],
      },
      {
        key: "ul-lower-1",
        name: "Lower (squat)",
        days: [2],
        description: "",
        exercises: [
          { slug: "back-squat", sets: 4, reps: [4, 6], rpe: 8, rest: 240 },
          { slug: "romanian-deadlift", sets: 3, reps: [8, 10], rest: 150 },
          { slug: "leg-press", sets: 3, reps: [12, 15], rest: 120 },
          { slug: "standing-calf-raise", sets: 4, reps: [10, 15], rest: 60 },
          { slug: "hanging-leg-raise", sets: 3, reps: [10, 15], rest: 60 },
        ],
      },
      {
        key: "ul-upper-2",
        name: "Upper (hypertrophy)",
        days: [4],
        description: "Same pattern, lighter and higher rep.",
        exercises: [
          { slug: "incline-dumbbell-press", sets: 4, reps: [8, 12], rest: 120 },
          { slug: "seated-cable-row", sets: 4, reps: [10, 12], rest: 90 },
          { slug: "seated-dumbbell-shoulder-press", sets: 3, reps: [10, 12], rest: 90 },
          { slug: "pull-up", sets: 3, reps: [6, 12], rest: 120 },
          { slug: "cable-fly", sets: 3, reps: [12, 15], rest: 60, superset: 1 },
          { slug: "triceps-pushdown", sets: 3, reps: [12, 15], rest: 60, superset: 1 },
        ],
      },
      {
        key: "ul-lower-2",
        name: "Lower (hinge)",
        days: [5],
        description: "",
        exercises: [
          { slug: "deadlift", sets: 3, reps: [3, 5], rpe: 8, rest: 240 },
          { slug: "bulgarian-split-squat", sets: 3, reps: [10, 12], rest: 120 },
          { slug: "lying-leg-curl", sets: 3, reps: [12, 15], rest: 75 },
          { slug: "hip-thrust", sets: 3, reps: [10, 12], rest: 90 },
          { slug: "seated-calf-raise", sets: 4, reps: [12, 20], rest: 45 },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------ */
  {
    key: "fullbody3",
    name: "Full Body 3x",
    blurb: "Three days a week, every muscle every session. Best option when life is busy.",
    daysPerWeek: 3,
    routines: [
      {
        key: "fb-a",
        name: "Full Body A",
        days: [1],
        description: "Squat + bench.",
        exercises: [
          { slug: "back-squat", sets: 3, reps: [5, 5], rpe: 8, rest: 180 },
          { slug: "barbell-bench-press", sets: 3, reps: [5, 5], rpe: 8, rest: 180 },
          { slug: "barbell-row", sets: 3, reps: [8, 10], rest: 120 },
          { slug: "lateral-raise", sets: 2, reps: [12, 15], rest: 45, superset: 1 },
          { slug: "hanging-leg-raise", sets: 2, reps: [10, 15], rest: 45, superset: 1 },
        ],
      },
      {
        key: "fb-b",
        name: "Full Body B",
        days: [3],
        description: "Deadlift + press.",
        exercises: [
          { slug: "deadlift", sets: 2, reps: [5, 5], rpe: 8, rest: 240 },
          { slug: "overhead-press", sets: 3, reps: [6, 8], rest: 150 },
          { slug: "pull-up", sets: 3, reps: [6, 10], rest: 120 },
          { slug: "leg-press", sets: 3, reps: [12, 15], rest: 90 },
          { slug: "triceps-pushdown", sets: 2, reps: [12, 15], rest: 45, superset: 1 },
          { slug: "barbell-curl", sets: 2, reps: [10, 12], rest: 45, superset: 1 },
        ],
      },
      {
        key: "fb-c",
        name: "Full Body C",
        days: [5],
        description: "Front squat + incline.",
        exercises: [
          { slug: "front-squat", sets: 3, reps: [6, 8], rest: 180 },
          { slug: "incline-barbell-bench-press", sets: 3, reps: [8, 10], rest: 150 },
          { slug: "seated-cable-row", sets: 3, reps: [10, 12], rest: 90 },
          { slug: "romanian-deadlift", sets: 3, reps: [10, 12], rest: 120 },
          { slug: "standing-calf-raise", sets: 3, reps: [12, 15], rest: 45 },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------ */
  {
    key: "531bbb",
    name: "5/3/1 — Boring But Big",
    blurb:
      "Wendler's classic. One main lift per day on a percentage of your training max, then 5x10 of the same lift. Log your TM in the routine notes.",
    daysPerWeek: 4,
    routines: [
      {
        key: "531-press",
        name: "5/3/1 — Overhead Press",
        days: [1],
        description: "Main: 5/3/1 at 65/75/85% of TM. BBB: 5x10 @ 50% TM.",
        exercises: [
          { slug: "overhead-press", sets: 3, reps: [1, 5], rpe: 9, rest: 180, notes: "5/3/1 top set is AMRAP" },
          { slug: "overhead-press", sets: 5, reps: [10, 10], rest: 90, notes: "BBB @ 50% TM" },
          { slug: "lat-pulldown", sets: 5, reps: [10, 12], rest: 75 },
          { slug: "hanging-leg-raise", sets: 3, reps: [12, 15], rest: 60 },
        ],
      },
      {
        key: "531-deadlift",
        name: "5/3/1 — Deadlift",
        days: [2],
        description: "Main: 5/3/1. BBB: 5x10 @ 50% TM.",
        exercises: [
          { slug: "deadlift", sets: 3, reps: [1, 5], rpe: 9, rest: 240, notes: "5/3/1 top set is AMRAP" },
          { slug: "deadlift", sets: 5, reps: [10, 10], rest: 120, notes: "BBB @ 50% TM" },
          { slug: "hanging-leg-raise", sets: 3, reps: [12, 15], rest: 60 },
          { slug: "standing-calf-raise", sets: 4, reps: [12, 15], rest: 45 },
        ],
      },
      {
        key: "531-bench",
        name: "5/3/1 — Bench Press",
        days: [4],
        description: "Main: 5/3/1. BBB: 5x10 @ 50% TM.",
        exercises: [
          { slug: "barbell-bench-press", sets: 3, reps: [1, 5], rpe: 9, rest: 210, notes: "5/3/1 top set is AMRAP" },
          { slug: "barbell-bench-press", sets: 5, reps: [10, 10], rest: 90, notes: "BBB @ 50% TM" },
          { slug: "dumbbell-row", sets: 5, reps: [10, 12], rest: 75 },
          { slug: "face-pull", sets: 3, reps: [15, 20], rest: 45 },
        ],
      },
      {
        key: "531-squat",
        name: "5/3/1 — Squat",
        days: [5],
        description: "Main: 5/3/1. BBB: 5x10 @ 50% TM.",
        exercises: [
          { slug: "back-squat", sets: 3, reps: [1, 5], rpe: 9, rest: 240, notes: "5/3/1 top set is AMRAP" },
          { slug: "back-squat", sets: 5, reps: [10, 10], rest: 120, notes: "BBB @ 50% TM" },
          { slug: "lying-leg-curl", sets: 5, reps: [10, 15], rest: 75 },
          { slug: "plank", sets: 3, reps: [1, 1], rest: 60, notes: "60s holds" },
        ],
      },
    ],
  },

  /* ------------------------------------------------------------ */
  {
    key: "ppl3",
    name: "Push / Pull / Legs — 3 day",
    blurb: "PPL once through per week. The minimum effective dose for a 3-day schedule.",
    daysPerWeek: 3,
    routines: [
      {
        key: "ppl3-push",
        name: "Push",
        days: [1],
        description: "",
        exercises: [
          { slug: "barbell-bench-press", sets: 4, reps: [6, 8], rest: 180 },
          { slug: "overhead-press", sets: 3, reps: [8, 10], rest: 150 },
          { slug: "incline-dumbbell-press", sets: 3, reps: [10, 12], rest: 90 },
          { slug: "lateral-raise", sets: 3, reps: [12, 15], rest: 45, superset: 1 },
          { slug: "triceps-pushdown", sets: 3, reps: [12, 15], rest: 45, superset: 1 },
        ],
      },
      {
        key: "ppl3-pull",
        name: "Pull",
        days: [3],
        description: "",
        exercises: [
          { slug: "deadlift", sets: 3, reps: [5, 5], rest: 240 },
          { slug: "pull-up", sets: 3, reps: [6, 10], rest: 150 },
          { slug: "seated-cable-row", sets: 3, reps: [10, 12], rest: 90 },
          { slug: "face-pull", sets: 3, reps: [15, 20], rest: 45, superset: 1 },
          { slug: "barbell-curl", sets: 3, reps: [10, 12], rest: 45, superset: 1 },
        ],
      },
      {
        key: "ppl3-legs",
        name: "Legs",
        days: [5],
        description: "",
        exercises: [
          { slug: "back-squat", sets: 4, reps: [6, 8], rest: 210 },
          { slug: "romanian-deadlift", sets: 3, reps: [8, 10], rest: 150 },
          { slug: "leg-press", sets: 3, reps: [12, 15], rest: 120 },
          { slug: "lying-leg-curl", sets: 3, reps: [12, 15], rest: 75 },
          { slug: "standing-calf-raise", sets: 4, reps: [10, 15], rest: 45 },
        ],
      },
    ],
  },
];
