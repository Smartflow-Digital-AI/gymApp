-- =====================================================================
--  Gym Tracker — Postgres schema
--  Run this once in the Supabase SQL editor (Database -> SQL Editor).
--
--  Design notes:
--   * Every id is a uuid generated CLIENT-side so rows can be created
--     offline and still upsert cleanly on reconnect.
--   * Every syncable table carries updated_at. The client pulls rows with
--     updated_at > its per-table cursor; conflicts resolve last-write-wins.
--   * RLS is on everywhere. This is a single-user app per account, but the
--     policies are written so multi-tenant is correct, not just private.
--   * exercises/routines allow user_id IS NULL for shared library rows.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------- enums
do $$ begin
  create type sex_t            as enum ('male','female');
  create type goal_t           as enum ('cut','maintain','bulk');
  create type activity_t       as enum ('sedentary','light','moderate','active','very_active');
  create type weight_unit_t    as enum ('kg','lb');
  create type set_type_t       as enum ('normal','warmup','dropset','failure','amrap');
  create type photo_pose_t     as enum ('front','side','back');
  create type meal_slot_t      as enum ('breakfast','lunch','dinner','snack');
  create type pr_kind_t        as enum ('e1rm','weight','reps','volume');
exception when duplicate_object then null; end $$;

-- ------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id                  uuid primary key references auth.users(id) on delete cascade,
  display_name        text,
  sex                 sex_t         not null default 'male',
  birth_date          date,
  height_cm           numeric(5,1),
  weight_unit         weight_unit_t not null default 'kg',
  activity_level      activity_t    not null default 'moderate',
  goal                goal_t        not null default 'maintain',
  target_kcal         integer,
  target_protein_g    integer,
  target_carbs_g      integer,
  target_fat_g        integer,
  default_rest_seconds integer      not null default 120,
  photo_reminder_days integer       not null default 14,
  last_photo_prompt_on date,
  updated_at          timestamptz   not null default now()
);

-- ------------------------------------------------------------ exercises
create table if not exists public.exercises (
  id                uuid primary key,
  user_id           uuid references auth.users(id) on delete cascade,  -- null = shared library
  name              text not null,
  slug              text not null,
  primary_muscle    text not null,
  secondary_muscles text[] not null default '{}',
  equipment         text not null,
  movement_pattern  text not null,
  demo_url          text,
  form_cues         text[] not null default '{}',
  is_custom         boolean not null default false,
  source            text not null default 'custom',
  external_id       text,
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz
);
create index if not exists exercises_user_idx on public.exercises(user_id);
create index if not exists exercises_updated_idx on public.exercises(updated_at);
create unique index if not exists exercises_user_slug_uniq
  on public.exercises(coalesce(user_id, '00000000-0000-0000-0000-000000000000'::uuid), slug);

-- ------------------------------------------------------------- routines
create table if not exists public.routines (
  id           uuid primary key,
  user_id      uuid references auth.users(id) on delete cascade,
  name         text not null,
  description  text,
  days_of_week smallint[] not null default '{}',   -- 0 = Sunday
  order_index  integer not null default 0,
  is_template  boolean not null default false,
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);
create index if not exists routines_user_idx on public.routines(user_id);
create index if not exists routines_updated_idx on public.routines(updated_at);

create table if not exists public.routine_exercises (
  id               uuid primary key,
  routine_id       uuid not null references public.routines(id) on delete cascade,
  exercise_id      uuid not null references public.exercises(id) on delete cascade,
  order_index      integer not null default 0,
  target_sets      integer not null default 3,
  target_reps_low  integer not null default 8,
  target_reps_high integer not null default 12,
  target_rpe       numeric(3,1),
  rest_seconds     integer not null default 120,
  superset_group   integer,
  notes            text,
  updated_at       timestamptz not null default now()
);
create index if not exists routine_exercises_routine_idx on public.routine_exercises(routine_id, order_index);
create index if not exists routine_exercises_updated_idx on public.routine_exercises(updated_at);

-- ------------------------------------------------------------- workouts
create table if not exists public.workouts (
  id              uuid primary key,
  user_id         uuid not null references auth.users(id) on delete cascade,
  routine_id      uuid references public.routines(id) on delete set null,
  name            text not null,
  started_at      timestamptz not null,
  finished_at     timestamptz,
  notes           text,
  total_volume_kg numeric(10,1) not null default 0,
  total_sets      integer not null default 0,
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);
create index if not exists workouts_user_started_idx on public.workouts(user_id, started_at desc);
create index if not exists workouts_updated_idx on public.workouts(updated_at);

create table if not exists public.workout_sets (
  id             uuid primary key,
  user_id        uuid not null references auth.users(id) on delete cascade,
  workout_id     uuid not null references public.workouts(id) on delete cascade,
  exercise_id    uuid not null references public.exercises(id) on delete cascade,
  exercise_order integer not null default 0,
  set_index      integer not null default 0,
  superset_group integer,
  set_type       set_type_t not null default 'normal',
  weight_kg      numeric(7,2) not null default 0,
  reps           integer not null default 0,
  rpe            numeric(3,1),
  is_complete    boolean not null default false,
  notes          text,
  est_1rm        numeric(7,2) not null default 0,
  is_pr          boolean not null default false,
  completed_at   timestamptz,
  updated_at     timestamptz not null default now()
);
create index if not exists workout_sets_workout_idx on public.workout_sets(workout_id, exercise_order, set_index);
create index if not exists workout_sets_exercise_idx on public.workout_sets(exercise_id, completed_at desc);
create index if not exists workout_sets_updated_idx on public.workout_sets(updated_at);

-- --------------------------------------------------------- body metrics
create table if not exists public.body_metrics (
  id            uuid primary key,
  user_id       uuid not null references auth.users(id) on delete cascade,
  measured_on   date not null,
  weight_kg     numeric(6,2),
  body_fat_pct  numeric(4,1),
  chest_cm      numeric(5,1),
  waist_cm      numeric(5,1),
  arm_cm        numeric(5,1),
  thigh_cm      numeric(5,1),
  shoulder_cm   numeric(5,1),
  notes         text,
  updated_at    timestamptz not null default now()
);
create unique index if not exists body_metrics_user_day_uniq on public.body_metrics(user_id, measured_on);
create index if not exists body_metrics_updated_idx on public.body_metrics(updated_at);

-- ------------------------------------------------------ progress photos
create table if not exists public.progress_photos (
  id           uuid primary key,
  user_id      uuid not null references auth.users(id) on delete cascade,
  taken_on     date not null,
  pose         photo_pose_t not null,
  storage_path text not null,
  width        integer not null default 0,
  height       integer not null default 0,
  bytes        integer not null default 0,
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);
create index if not exists progress_photos_user_day_idx on public.progress_photos(user_id, taken_on desc);
create index if not exists progress_photos_updated_idx on public.progress_photos(updated_at);

-- ---------------------------------------------------------------- foods
create table if not exists public.foods (
  id                uuid primary key,
  user_id           uuid references auth.users(id) on delete cascade,
  name              text not null,
  brand             text,
  barcode           text,
  serving_size_g    numeric(7,2) not null default 100,
  serving_label     text,
  kcal_per_100g     numeric(7,2) not null default 0,
  protein_per_100g  numeric(6,2) not null default 0,
  carbs_per_100g    numeric(6,2) not null default 0,
  fat_per_100g      numeric(6,2) not null default 0,
  source            text not null default 'custom',
  is_favourite      boolean not null default false,
  updated_at        timestamptz not null default now()
);
create index if not exists foods_user_idx on public.foods(user_id);
create index if not exists foods_barcode_idx on public.foods(barcode);
create index if not exists foods_updated_idx on public.foods(updated_at);

-- ---------------------------------------------------------------- meals
create table if not exists public.meals (
  id                    uuid primary key,
  user_id               uuid not null references auth.users(id) on delete cascade,
  eaten_on              date not null,
  slot                  meal_slot_t not null default 'snack',
  name                  text not null,
  kcal                  integer not null default 0,
  protein_g             numeric(6,1) not null default 0,
  carbs_g               numeric(6,1) not null default 0,
  fat_g                 numeric(6,1) not null default 0,
  items                 jsonb not null default '[]'::jsonb,
  is_favourite_template boolean not null default false,
  updated_at            timestamptz not null default now(),
  deleted_at            timestamptz
);
create index if not exists meals_user_day_idx on public.meals(user_id, eaten_on desc);
create index if not exists meals_updated_idx on public.meals(updated_at);

-- ----------------------------------------------------- personal records
create table if not exists public.personal_records (
  id          uuid primary key,
  user_id     uuid not null references auth.users(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  kind        pr_kind_t not null,
  value       numeric(8,2) not null,
  weight_kg   numeric(7,2),
  reps        integer,
  workout_id  uuid references public.workouts(id) on delete set null,
  achieved_on date not null,
  updated_at  timestamptz not null default now()
);
create index if not exists prs_user_exercise_idx on public.personal_records(user_id, exercise_id, kind);
create index if not exists prs_updated_idx on public.personal_records(updated_at);

-- ============================================================ updated_at
-- The client sets updated_at explicitly (it needs the value it wrote for its
-- sync cursor), but this guards against a client that forgets.
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  if new.updated_at is null or new.updated_at = old.updated_at then
    new.updated_at = now();
  end if;
  return new;
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'profiles','exercises','routines','routine_exercises','workouts','workout_sets',
    'body_metrics','progress_photos','foods','meals','personal_records'
  ] loop
    execute format(
      'drop trigger if exists touch_%1$s on public.%1$s;
       create trigger touch_%1$s before update on public.%1$s
       for each row execute function public.touch_updated_at();', t);
  end loop;
end $$;

-- =================================================================== RLS
alter table public.profiles          enable row level security;
alter table public.exercises         enable row level security;
alter table public.routines          enable row level security;
alter table public.routine_exercises enable row level security;
alter table public.workouts          enable row level security;
alter table public.workout_sets      enable row level security;
alter table public.body_metrics      enable row level security;
alter table public.progress_photos   enable row level security;
alter table public.foods             enable row level security;
alter table public.meals             enable row level security;
alter table public.personal_records  enable row level security;

-- profiles: you are your own row
drop policy if exists profiles_own on public.profiles;
create policy profiles_own on public.profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

-- Tables owned directly by user_id. Shared-library rows (user_id IS NULL) in
-- exercises/routines are readable by everyone but writable by nobody.
do $$
declare t text;
begin
  foreach t in array array[
    'workouts','workout_sets','body_metrics','progress_photos','meals','personal_records'
  ] loop
    execute format('drop policy if exists %1$s_own on public.%1$s;', t);
    execute format(
      'create policy %1$s_own on public.%1$s
         for all using (auth.uid() = user_id) with check (auth.uid() = user_id);', t);
  end loop;

  foreach t in array array['exercises','routines','foods'] loop
    execute format('drop policy if exists %1$s_read on public.%1$s;', t);
    execute format('drop policy if exists %1$s_write on public.%1$s;', t);
    execute format(
      'create policy %1$s_read on public.%1$s
         for select using (user_id is null or auth.uid() = user_id);', t);
    execute format(
      'create policy %1$s_write on public.%1$s
         for all using (auth.uid() = user_id) with check (auth.uid() = user_id);', t);
  end loop;
end $$;

-- routine_exercises is owned through its routine
drop policy if exists routine_exercises_own on public.routine_exercises;
create policy routine_exercises_own on public.routine_exercises
  for all
  using (exists (
    select 1 from public.routines r
    where r.id = routine_id and (r.user_id is null or r.user_id = auth.uid())
  ))
  with check (exists (
    select 1 from public.routines r
    where r.id = routine_id and r.user_id = auth.uid()
  ));

-- ======================================================= auto-profile row
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- =============================================================== storage
-- Private bucket for progress photos. Paths are "<user_id>/<date>/<pose>-<id>.webp",
-- so the first path segment is the owner check.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos', 'progress-photos', false, 2097152, array['image/webp','image/jpeg','image/png'])
on conflict (id) do nothing;

drop policy if exists photos_select on storage.objects;
create policy photos_select on storage.objects
  for select using (
    bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists photos_insert on storage.objects;
create policy photos_insert on storage.objects
  for insert with check (
    bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists photos_update on storage.objects;
create policy photos_update on storage.objects
  for update using (
    bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists photos_delete on storage.objects;
create policy photos_delete on storage.objects
  for delete using (
    bucket_id = 'progress-photos' and (storage.foldername(name))[1] = auth.uid()::text
  );
