"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { format, parseISO } from "date-fns";
import { Camera, ChevronRight, Flame, Play, TrendingDown, TrendingUp, Trophy } from "lucide-react";
import { db } from "@/lib/db";
import { SyncBadge } from "@/components/sync-badge";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { WeightTrendChart } from "@/components/charts/weight-trend-chart";
import { SessionCoverage } from "@/components/session-coverage";
import { AnimatedNumber, ProgressRing, Sheen } from "@/components/motion";
import { useProfile } from "@/hooks/use-profile";
import { todaysRoutine } from "@/lib/routines";
import { nextPhotoDue } from "@/lib/photos";
import { startOfWeekISO, weekStreak, weightTrend, weeklyRateKg } from "@/lib/calc";
import { cn, fmtWeight } from "@/lib/utils";

const WEEKLY_TARGET = 4;

/**
 * Home. Answers the only question that matters at 5am — what am I doing today
 * — in the first screenful, then backs it with the numbers that keep you
 * turning up.
 */
export default function DashboardPage() {
  const profile = useProfile();
  const unit = profile?.weight_unit ?? "kg";

  const data = useLiveQuery(async () => {
    const weekStart = startOfWeekISO();
    const workouts = await db.workouts.filter((w) => !w.deleted_at && !!w.finished_at).toArray();
    const metrics = await db.body_metrics.orderBy("measured_on").toArray();
    const routine = await todaysRoutine();
    const photo = await nextPhotoDue(profile?.photo_reminder_days ?? 14);
    const prs = await db.personal_records.orderBy("achieved_on").reverse().limit(3).toArray();

    const thisWeek = workouts.filter((w) => (w.finished_at ?? "").slice(0, 10) >= weekStart);
    const routineExercises = routine
      ? await db.routine_exercises.where("routine_id").equals(routine.id).toArray()
      : [];

    return {
      routine,
      routineExerciseIds: routineExercises.map((r) => r.exercise_id),
      photo,
      prs,
      metrics,
      streak: weekStreak(workouts.map((w) => (w.finished_at ?? "").slice(0, 10))),
      weekVolume: thisWeek.reduce((a, w) => a + w.total_volume_kg, 0),
      weekSessions: thisWeek.length,
      weekSets: thisWeek.reduce((a, w) => a + w.total_sets, 0),
    };
  }, [profile?.photo_reminder_days]);

  const trend = data ? weightTrend(data.metrics) : [];
  const latestTrend = trend[trend.length - 1]?.trend ?? null;
  const rate = weeklyRateKg(trend);

  const hour = new Date().getHours();
  const greeting = hour < 5 ? "Still up" : hour < 12 ? "Morning" : hour < 17 ? "Afternoon" : "Evening";
  const sessions = data?.weekSessions ?? 0;

  return (
    <div className="page">
      {/* top bar */}
      <header className="safe-top flex items-center justify-between pb-3 pt-3">
        <div>
          <p className="eyebrow">{format(new Date(), "EEEE d MMMM")}</p>
          <h1 className="text-xl font-bold tracking-tight">
            {greeting}
            {profile?.display_name ? `, ${profile.display_name}` : ""}
          </h1>
        </div>
        <SyncBadge />
      </header>

      {/* ---------------- hero ---------------- */}
      <section className="hero grain rise mb-3 p-5">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="eyebrow text-primary/80">
              {data?.routine ? "Today's session" : "No session scheduled"}
            </p>
            <h2 className="mt-1 text-[1.75rem] font-bold leading-[1.05] tracking-tight">
              {data?.routine ? data.routine.name : "Rest day"}
            </h2>
            <p className="mt-1.5 line-clamp-2 text-sm text-muted-foreground">
              {data?.routine?.description ||
                (data?.routine
                  ? `${data.routineExerciseIds.length} exercises`
                  : "Nothing on the plan. Train anyway if you feel good.")}
            </p>
          </div>

          {!!data?.routineExerciseIds.length && (
            <SessionCoverage
              exerciseIds={data.routineExerciseIds}
              height={104}
              showList={false}
            />
          )}
        </div>

        <Button asChild size="lg" className="relative mt-4 w-full overflow-hidden glow-primary">
          <Link href="/workout">
            <Play className="fill-current" />
            {data?.routine ? `Start ${data.routine.name}` : "Start a workout"}
            <Sheen />
          </Link>
        </Button>
      </section>

      {/* ---------------- week ---------------- */}
      <section className="surface rise mb-3 flex items-center gap-4 p-4">
        <ProgressRing progress={sessions / WEEKLY_TARGET} size={92} stroke={8}>
          <div className="text-center">
            <span className="num text-2xl font-bold leading-none">{sessions}</span>
            <span className="num block text-[10px] text-muted-foreground">of {WEEKLY_TARGET}</span>
          </div>
        </ProgressRing>

        <div className="min-w-0 flex-1">
          <p className="eyebrow">This week</p>
          <p className="mt-0.5 text-lg font-bold leading-tight">
            {sessions >= WEEKLY_TARGET
              ? "Target hit"
              : sessions === 0
                ? "Nothing logged yet"
                : `${WEEKLY_TARGET - sessions} to go`}
          </p>
          <div className="mt-2 flex gap-4">
            <div>
              <p className="num text-base font-bold leading-none">
                <AnimatedNumber value={data?.weekSets ?? 0} />
              </p>
              <p className="eyebrow mt-0.5">Sets</p>
            </div>
            <div>
              <p className="num text-base font-bold leading-none">
                <AnimatedNumber
                  value={Math.round((data?.weekVolume ?? 0) / 100) / 10}
                  decimals={1}
                />
                <span className="ml-0.5 text-xs font-medium text-muted-foreground">t</span>
              </p>
              <p className="eyebrow mt-0.5">Volume</p>
            </div>
            <div>
              <p className="num flex items-baseline gap-1 text-base font-bold leading-none">
                <Flame className={cn("size-4", data?.streak ? "text-primary" : "text-muted-foreground")} />
                <AnimatedNumber value={data?.streak ?? 0} />
              </p>
              <p className="eyebrow mt-0.5">Week streak</p>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------- body weight ---------------- */}
      {trend.length > 1 && (
        <section className="surface rise mb-3 p-4 pb-2">
          <div className="mb-1 flex items-center justify-between">
            <p className="eyebrow">Body weight</p>
            <Link href="/progress" className="text-[11px] font-medium text-primary">
              Progress
            </Link>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="display text-[2.2rem]">
              {latestTrend != null ? fmtWeight(latestTrend, unit) : "—"}
            </span>
            <span className="text-sm text-muted-foreground">{unit}</span>
            {rate != null && (
              <span
                className={cn(
                  "num ml-auto flex items-center gap-1 text-sm font-semibold",
                  rate < 0 ? "text-protein" : "text-primary",
                )}
              >
                {rate < 0 ? <TrendingDown className="size-4" /> : <TrendingUp className="size-4" />}
                {rate > 0 ? "+" : ""}
                {rate} {unit}/wk
              </span>
            )}
          </div>
          <WeightTrendChart metrics={data?.metrics ?? []} unit={unit} height={132} />
        </section>
      )}

      {/* ---------------- records ---------------- */}
      {!!data?.prs.length && (
        <section className="surface rise mb-3 p-4">
          <p className="eyebrow mb-2 flex items-center gap-1.5">
            <Trophy className="size-3.5 text-primary" /> Latest records
          </p>
          <ul className="space-y-2">
            {data.prs.map((pr) => (
              <PrRow
                key={pr.id}
                exerciseId={pr.exercise_id}
                kind={pr.kind}
                value={pr.value}
                date={pr.achieved_on}
                unit={unit}
              />
            ))}
          </ul>
        </section>
      )}

      {/* ---------------- photo nudge ---------------- */}
      {data?.photo && data.photo.overdueDays > 0 && (
        <Link href="/photos" className="surface-lit rise flex items-center gap-3 p-4">
          <Camera className="size-5 text-primary" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">Progress photos due</p>
            <p className="text-[11px] text-muted-foreground">
              {data.photo.overdueDays} day{data.photo.overdueDays === 1 ? "" : "s"} overdue
            </p>
          </div>
          <ChevronRight className="size-4 text-muted-foreground" />
        </Link>
      )}
    </div>
  );
}

function PrRow({
  exerciseId,
  kind,
  value,
  date,
  unit,
}: {
  exerciseId: string;
  kind: string;
  value: number;
  date: string;
  unit: "kg" | "lb";
}) {
  const exercise = useLiveQuery(() => db.exercises.get(exerciseId), [exerciseId]);
  const label = kind === "e1rm" ? "Est. 1RM" : kind === "weight" ? "Top weight" : "Reps";

  return (
    <li className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{exercise?.name ?? "…"}</p>
        <p className="eyebrow">
          {label} · {format(parseISO(date), "d MMM")}
        </p>
      </div>
      <Badge>{kind === "reps" ? `${value} reps` : `${fmtWeight(value, unit)} ${unit}`}</Badge>
    </li>
  );
}
