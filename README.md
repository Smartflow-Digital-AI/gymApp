# Gym Tracker

A single-user, phone-first, **offline-first** strength training log. Installs to
your home screen as a PWA, works with no signal in the gym basement, and syncs to
Supabase when you're back on a network.

Built for one person — you. No sharing, no social feed, no subscription.

---

## What's in it

| Area | What it does |
|---|---|
| **Workout logging** | Start from a routine or empty. Last session's weight/reps are pre-filled; the "last time: 80kg × 8, 80kg × 7" line sits under every exercise. Rest timer starts the instant a set is ticked. Supersets, dropsets, warmups, failure and AMRAP sets, RPE, per-exercise notes. |
| **Exercise library** | 75 curated movements ship in the bundle (with form cues), then ~850 more are pulled from [wger](https://wger.de) on first launch and cached. Filter by muscle, equipment, movement pattern. Add your own. |
| **Routines** | Five proven programs pre-built: PPL 6-day, PPL 3-day, Upper/Lower 4-day, Full Body 3×, and 5/3/1 Boring But Big. Assign routines to weekdays; today's shows on the home screen. |
| **Progress** | Body weight with a 7-day moving average (and kg/week rate from a least-squares fit), per-exercise estimated-1RM curves, weekly hard sets per muscle group, auto-detected PRs. Chest/waist/arms/thighs/shoulders measurements. |
| **Progress photos** | Front/side/back, compressed client-side to WebP at 1080px / ~200 KB before upload. Side-by-side comparison with a draggable divider, plus a timeline grid. Bi-weekly reminder. |
| **Nutrition** | Calorie + macro targets derived from your stats (Mifflin–St Jeor → TDEE → goal adjustment), or set manually. Quick-log, one-tap favourite meals, barcode/product lookup via Open Food Facts (which has real South African products). Daily macro rings and a 7-day average. Deliberately not MyFitnessPal. |
| **Auth** | Supabase email + password once, then a 4–8 digit PIN or Face ID / fingerprint for daily unlock. Session persists indefinitely. |

---

## Setup

### 1. Install

```bash
npm install
```

### 2. Create a Supabase project

<https://supabase.com/dashboard> → **New project**.

### 3. Run the schema

Open **Database → SQL Editor**, paste the whole of [`supabase/schema.sql`](supabase/schema.sql),
and run it. It creates every table, index, RLS policy, the `updated_at` triggers,
the auto-profile trigger, and the private `progress-photos` storage bucket with
its per-user path policies.

### 4. Environment variables

```bash
cp .env.example .env.local
```

Then fill in:

| Variable | Where to find it | Required |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project Settings → API → Project URL | **yes** |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Project Settings → API → anon/public key | **yes** |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API → service_role key | only for the optional seed script |
| `NEXT_PUBLIC_SUPABASE_PHOTO_BUCKET` | defaults to `progress-photos` | no |
| `NEXT_PUBLIC_EXERCISE_SOURCE` | `wger` (default, free) or `exercisedb` | no |
| `EXERCISEDB_RAPIDAPI_KEY` | RapidAPI, only if you want ExerciseDB's GIFs | no |
| `NEXT_PUBLIC_WEBAUTHN_RP_ID` | `localhost` for dev; your deployed hostname in production | no |
| `NEXT_PUBLIC_WEBAUTHN_RP_NAME` | display name in the biometric prompt | no |

> `SUPABASE_SERVICE_ROLE_KEY` bypasses RLS. It is only read by
> `scripts/seed-exercises.mjs` and never reaches the browser. Leave it blank if
> you're not running that script.

### 5. Email confirmation (optional but convenient)

For a single-user app, **Authentication → Providers → Email → turn off
"Confirm email"** so sign-up logs you straight in. Leave it on if you prefer.

### 6. Run

```bash
npm run dev
```

Open <http://localhost:3000>, create your account, then go to **Me → Security**
and set a PIN and/or turn on biometric unlock.

---

## Optional: seed the library server-side

The app seeds its own IndexedDB on first launch, so **you don't need this**. Run
it only if you want the exercise library to also live in Postgres as shared rows:

```bash
node scripts/seed-exercises.mjs           # 75 built-ins
node scripts/seed-exercises.mjs --wger    # + ~850 from wger
```

It's idempotent — safe to re-run.

Routine templates are installed from inside the app (**Routines → Templates**),
because they resolve exercise slugs against whatever library exists on the device.

---

## Installing to your phone

**iPhone** — open the site in Safari (not Chrome), Share → **Add to Home Screen**.
Safari is the only iOS browser that can install a PWA.

**Android** — Chrome shows an install prompt, or ⋮ → **Install app**.

PWA features (service worker, install prompt) are **disabled in dev** on purpose,
so test the installed experience against a production build:

```bash
npm run build && npm start
```

For biometric unlock to work on your phone, the app must be served over HTTPS
from a real hostname, and `NEXT_PUBLIC_WEBAUTHN_RP_ID` must match that hostname
exactly. Deploy to Vercel (or anything with TLS) and set it there.

---

## How offline works

```
  UI  ──▶  Dexie / IndexedDB  ──▶  sync_queue  ──▶  Postgres
          (the source of truth)                    (the backup)
```

- **Nothing in the UI awaits the network.** Every read is a Dexie `liveQuery`;
  every write goes through `put()` / `remove()` in `src/lib/db.ts`, which writes
  the row and enqueues it in the same transaction. The queue can't drift from
  the data.
- **Repeated edits collapse.** Typing a weight re-saves the set on every blur;
  the queue keeps one entry per row, not forty.
- **Conflicts resolve last-write-wins on `updated_at`.** Fine for one person on
  one or two devices, which is what this is.
- **Sync triggers** on `online`, on tab focus, every 5 minutes, and on demand
  from the sync badge in any header.
- **Photos** are compressed and parked as blobs in IndexedDB, then uploaded to
  Storage when there's signal. The comparison view reads the local blob while
  it's still queued, so a photo is visible immediately.
- **The service worker** caches the app shell (NetworkFirst), exercise GIFs
  (CacheFirst, 90 days) and the two APIs (StaleWhileRevalidate).

The sync badge says **"3 saved on device"** rather than "offline", because the
thing you need to know mid-workout is that nothing was lost.

---

## Project layout

```
src/
  app/
    page.tsx                 Dashboard
    login/  lock/            Password once, then PIN / biometric
    workout/                 Start screen
    workout/active/          ← the screen that matters
    history/  history/[id]/  Session list + detail
    progress/                Body · Strength · Volume tabs
    photos/                  Capture · Compare · Timeline
    nutrition/               Rings, day log, favourites, product search
    exercises/               Library + custom exercises
    routines/  routines/[id] Templates + editor
    me/                      Stats, targets, security, sync
  components/
    set-row.tsx              One logged set. The most-used component here.
    rest-timer.tsx           Docked above the nav
    exercise-picker.tsx      Chip filters, no dropdowns
    macro-rings.tsx          Three labelled arcs
    photo-compare.tsx        Draggable divider
    charts/                  Recharts wrappers + validated colour tokens
    ui/                      shadcn primitives (tap targets enlarged)
  lib/
    db.ts                    Dexie schema + put/remove/applyRemote
    sync.ts                  push / pull / photo upload / lifecycle
    types.ts                 Mirrors supabase/schema.sql 1:1
    calc.ts                  e1RM, volume, weight trend, TDEE, streaks
    auth.ts                  PIN (PBKDF2) + WebAuthn + session
    workouts.ts              Start/finish, sets, PR detection, hydration
    routines.ts              Template install, routine CRUD
    nutrition.ts  metrics.ts  photos.ts  images.ts
    exercise-api.ts          wger / ExerciseDB mappers
    openfoodfacts.ts         Product search + barcode
    seed/                    75 exercises (JSON) + 5 programs
supabase/schema.sql          Tables, indexes, RLS, triggers, storage bucket
scripts/seed-exercises.mjs   Optional server-side library seed
```

---

## Design decisions worth knowing

**Dark by default, near-black.** Gyms are dark and phone screens are bright. The
theme is `hsl(240 8% 4%)`, not grey.

**Numbers are the loudest thing on screen.** Tabular figures everywhere (`.num`),
so rows don't jitter as you type. Weight and reps are 20px bold in fixed-width
columns; the tick is a 48px target.

**Tap targets are 56px minimum**, 72px for primary actions. The whole logging
flow is reachable one-handed in the bottom two-thirds of the screen.

**The rest timer starts itself.** You tick the set, the timer runs. It counts
from a wall-clock end time, not a ticking counter, so it stays accurate when the
screen sleeps.

**Set type cycles by tapping the set number** — normal → warmup → dropset →
failure → AMRAP. No menu.

**Streaks are weekly, not daily.** A day streak punishes rest days, which is
backwards for lifting. Default is 3+ sessions/week.

**Chart colours were validated, not chosen.** The categorical series palette
passes OKLCH lightness band, chroma floor, adjacent-pair colour-vision-deficiency
separation (protan/deutan/tritan) and contrast against the dark surface. They're
in `src/components/charts/chart-theme.ts` — re-validate if you change them.

**Weekly volume counts secondary muscles as half a set**, which is the
convention most hypertrophy programming uses.

---

## Known limits

- **Barcode lookup is by typed digits, not camera scan.** Adding a real scanner
  means `BarcodeDetector` (Chrome/Android only) or a wasm library like ZXing —
  the Open Food Facts lookup itself is already wired, so it's a drop-in.
- **The bi-weekly photo reminder is an in-app prompt**, not a push notification.
  Real scheduled push needs a server and VAPID keys; the dashboard card and the
  overdue badge cover it for a single user.
- **Last-write-wins** means a simultaneous edit to the same row on two devices
  loses one of them. Correct behaviour for one person; not a team tool.
- **Estimated 1RM caps at 12 reps** (Epley drifts badly past that).
- Exercise data from wger is **CC-BY-SA 4.0**; Open Food Facts data is
  **ODbL**. Fine for personal use — check the licences before shipping this
  publicly.

---

## Scripts

```bash
npm run dev      # dev server (PWA disabled)
npm run build    # production build (PWA enabled)
npm start        # serve the production build
npm run lint
npm run seed     # scripts/seed-exercises.mjs
```
