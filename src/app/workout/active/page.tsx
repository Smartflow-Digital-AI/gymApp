"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  Link2,
  MessageSquare,
  MoreVertical,
  Plus,
  Timer,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { db } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SetRow } from "@/components/set-row";
import { RestTimerBar } from "@/components/rest-timer";
import { ExercisePicker } from "@/components/exercise-picker";
import { SyncBadge } from "@/components/sync-badge";
import { MuscleMapWithKey } from "@/components/muscle-map";
import { ExerciseAnimation } from "@/components/exercise-animation";
import { AnimatedNumber } from "@/components/motion";
import { SessionCoverage } from "@/components/session-coverage";
import { useSession } from "@/hooks/use-session";
import { useProfile } from "@/hooks/use-profile";
import { useRestTimer } from "@/hooks/use-rest-timer";
import {
  addAnotherSet,
  addExerciseToWorkout,
  completeSet,
  deleteSet,
  discardWorkout,
  finishWorkout,
  formatLastSession,
  hydrateWorkout,
  removeExerciseFromWorkout,
  uncompleteSet,
  updateSet,
} from "@/lib/workouts";
import { setVolume } from "@/lib/calc";
import { buzz, cn, humanDuration, titleCase } from "@/lib/utils";
import type { ActiveExerciseBlock, PersonalRecord, WorkoutSet } from "@/lib/types";

export default function ActiveWorkoutPage() {
  return (
    <Suspense fallback={<div className="page pt-20 text-center text-muted-foreground">Loading…</div>}>
      <ActiveWorkout />
    </Suspense>
  );
}

function ActiveWorkout() {
  const params = useSearchParams();
  const router = useRouter();
  const workoutId = params.get("id") ?? "";
  const { user } = useSession();
  const profile = useProfile();
  const unit = profile?.weight_unit ?? "kg";

  const timer = useRestTimer();
  const [picker, setPicker] = useState(false);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [prToast, setPrToast] = useState<{ name: string; prs: PersonalRecord[] } | null>(null);
  const [elapsed, setElapsed] = useState(0);

  const workout = useLiveQuery(() => (workoutId ? db.workouts.get(workoutId) : undefined), [workoutId]);

  // hydrateWorkout re-runs whenever any set changes, which is what we want —
  // Dexie's liveQuery handles the invalidation.
  const blocks = useLiveQuery(
    () => (workoutId ? hydrateWorkout(workoutId) : Promise.resolve([])),
    [workoutId],
    [] as ActiveExerciseBlock[],
  );

  useEffect(() => {
    if (!workout?.started_at) return;
    const tick = () => setElapsed(Date.now() - new Date(workout.started_at).getTime());
    tick();
    const id = window.setInterval(tick, 30_000);
    return () => window.clearInterval(id);
  }, [workout?.started_at]);

  // Ask for notification permission once, so the rest timer can fire in the
  // background. Silent if the user says no.
  useEffect(() => {
    if (typeof Notification === "undefined") return;
    if (Notification.permission === "default") void Notification.requestPermission();
  }, []);

  const stats = useMemo(() => {
    const all = (blocks ?? []).flatMap((b) => b.sets);
    const done = all.filter((s) => s.is_complete);
    return {
      sets: done.filter((s) => s.set_type !== "warmup").length,
      totalSets: all.length,
      volume: done.reduce((a, s) => a + setVolume(s), 0),
      prs: done.filter((s) => s.is_pr).length,
    };
  }, [blocks]);

  const onComplete = useCallback(
    async (set: WorkoutSet, block: ActiveExerciseBlock) => {
      if (!user) return;
      const { prs } = await completeSet(set.id, user.id);
      if (prs.length) {
        buzz([20, 50, 20, 50, 40]);
        setPrToast({ name: block.exercise.name, prs });
        window.setTimeout(() => setPrToast(null), 4000);
      }
      // Rest starts the moment the set is logged, not when you remember to tap.
      timer.start(block.rest_seconds || profile?.default_rest_seconds || 120);
    },
    [user, timer, profile?.default_rest_seconds],
  );

  const finish = async () => {
    await finishWorkout(workoutId);
    router.replace(`/history/${workoutId}`);
  };

  if (!workoutId || workout === null) {
    return <div className="page pt-20 text-center text-muted-foreground">Workout not found.</div>;
  }

  return (
    <div className="page pb-40">
      {/* Session header */}
      <header className="safe-top sticky top-0 z-30 -mx-4 mb-3 border-b border-border bg-background/90 px-4 pb-2 pt-3 backdrop-blur-xl">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-lg font-bold leading-tight">{workout?.name ?? "Workout"}</h1>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="num font-semibold text-foreground">{humanDuration(elapsed)}</span>
              <span className="num">
                <AnimatedNumber value={stats.sets} /> sets
              </span>
              <span className="num">
                <AnimatedNumber value={Math.round(stats.volume)} /> {unit}
              </span>
              <SyncBadge />
            </div>
          </div>
          <Button size="sm" onClick={() => setConfirmFinish(true)}>
            Finish
          </Button>
        </div>
      </header>

      {/* Exercise blocks */}
      <div className="space-y-3">
        {(blocks ?? []).map((block, i) => {
          const prev = blocks?.[i - 1];
          const continuesSuperset =
            block.superset_group != null && prev?.superset_group === block.superset_group;

          return (
            <div key={block.exercise.id}>
              {continuesSuperset && (
                <div className="mb-1 flex items-center gap-1.5 pl-1 text-[11px] font-semibold uppercase tracking-wide text-primary">
                  <Link2 className="size-3" /> superset
                </div>
              )}
              <ExerciseBlock
                block={block}
                unit={unit}
                onComplete={(set) => void onComplete(set, block)}
                onStartRest={() => timer.start(block.rest_seconds || 120)}
                workoutId={workoutId}
              />
            </div>
          );
        })}
      </div>

      {(blocks ?? []).length === 0 && (
        <p className="py-10 text-center text-sm text-muted-foreground">
          Empty session. Add your first exercise below.
        </p>
      )}

      <Button variant="outline" size="lg" className="mt-4 w-full" onClick={() => setPicker(true)}>
        <Plus /> Add exercise
      </Button>

      <Button
        variant="ghost"
        className="mt-2 w-full text-destructive"
        onClick={async () => {
          if (confirm("Discard this workout? Nothing will be saved.")) {
            await discardWorkout(workoutId);
            router.replace("/workout");
          }
        }}
      >
        <Trash2 /> Discard workout
      </Button>

      {/* Rest timer */}
      {(timer.running || timer.finished) && (
        <RestTimerBar
          remaining={timer.remaining}
          duration={timer.duration}
          finished={timer.finished}
          onAdjust={timer.adjust}
          onStop={timer.stop}
        />
      )}

      {/* PR celebration */}
      {prToast && (
        <div className="fixed inset-x-0 top-20 z-50 mx-auto w-full max-w-lg animate-pr-pop px-4">
          <div className="flex items-center gap-3 rounded-xl border border-primary bg-card p-3 shadow-2xl">
            <Trophy className="size-7 shrink-0 text-primary" />
            <div className="min-w-0">
              <p className="truncate font-bold">{prToast.name}</p>
              <p className="text-sm text-muted-foreground">
                New {prToast.prs.map((p) => prLabel(p)).join(" + ")}
              </p>
            </div>
          </div>
        </div>
      )}

      <ExercisePicker
        open={picker}
        onOpenChange={setPicker}
        multi
        onPick={async (list) => {
          for (const ex of list) await addExerciseToWorkout(workoutId, ex);
        }}
      />

      {/* Finish confirmation */}
      <Dialog open={confirmFinish} onOpenChange={setConfirmFinish}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Finish workout?</DialogTitle>
          </DialogHeader>
          <div className="hero grain mb-3 p-4 text-center">
            <p className="eyebrow">Session complete</p>
            <p className="display mt-1 text-primary text-glow">
              <AnimatedNumber value={Math.round(stats.volume)} />
            </p>
            <p className="eyebrow mt-1">{unit} moved in {humanDuration(elapsed)}</p>
            <SessionCoverage
              exerciseIds={(blocks ?? []).map((b) => b.exercise.id)}
              height={120}
              showList={false}
            />
          </div>

          <div className="mb-4 grid grid-cols-3 gap-2 text-center">
            <Summary label="Sets" value={stats.sets} />
            <Summary label="Exercises" value={(blocks ?? []).length} />
            <Summary label="PRs" value={stats.prs} />
          </div>

          {stats.prs > 0 && (
            <div className="surface-lit mb-3 flex items-center gap-3 p-3">
              <Trophy className="size-6 shrink-0 text-primary" />
              <p className="text-sm font-semibold">
                {stats.prs} personal record{stats.prs === 1 ? "" : "s"} today. Log it and move on.
              </p>
            </div>
          )}
          {stats.totalSets > stats.sets && (
            <p className="mb-3 text-sm text-muted-foreground">
              {stats.totalSets - stats.sets} unlogged set
              {stats.totalSets - stats.sets === 1 ? "" : "s"} will be dropped.
            </p>
          )}
          <Button size="lg" className="w-full" onClick={finish}>
            Finish
          </Button>
          <Button variant="ghost" className="mt-1 w-full" onClick={() => setConfirmFinish(false)}>
            Keep going
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function prLabel(pr: PersonalRecord): string {
  if (pr.kind === "e1rm") return `est. 1RM ${pr.value}kg`;
  if (pr.kind === "weight") return `top weight ${pr.value}kg`;
  if (pr.kind === "reps") return `${pr.value} reps`;
  return pr.kind;
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <div className="surface p-2.5">
      <div className="num text-xl font-bold">
        <AnimatedNumber value={value} />
      </div>
      <div className="eyebrow mt-0.5">{label}</div>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function ExerciseBlock({
  block,
  unit,
  onComplete,
  onStartRest,
  workoutId,
}: {
  block: ActiveExerciseBlock;
  unit: "kg" | "lb";
  onComplete: (set: WorkoutSet) => void;
  onStartRest: () => void;
  workoutId: string;
}) {
  const [menu, setMenu] = useState(false);
  const [showNote, setShowNote] = useState(false);
  const [note, setNote] = useState(block.sets[0]?.notes ?? "");
  const showRpe = true;

  return (
    <section className="surface p-2">
      <div className="flex items-start gap-2 px-1 pb-1 pt-1">
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold leading-tight">{block.exercise.name}</h2>
          {/* The one line that makes progressive overload automatic. */}
          <p className="truncate text-[11px] text-muted-foreground">
            Last time: {formatLastSession(block.lastSession, unit)}
          </p>
        </div>
        <Badge variant="outline" className="mt-0.5 shrink-0">
          {block.target_reps_low === block.target_reps_high
            ? `${block.target_sets}×${block.target_reps_low}`
            : `${block.target_sets}×${block.target_reps_low}–${block.target_reps_high}`}
        </Badge>
        <button
          type="button"
          onClick={() => setMenu(true)}
          className="-mr-1 -mt-1 rounded-md p-1.5 text-muted-foreground hover:bg-secondary"
          aria-label="Exercise options"
        >
          <MoreVertical className="size-4" />
        </button>
      </div>

      {/* column headings, once per block */}
      <div className="flex items-center gap-1.5 px-1.5 pb-0.5 text-[9px] font-semibold uppercase tracking-widest text-muted-foreground">
        <span className="w-9 shrink-0 text-center">Set</span>
        <span className="flex-1 text-center">{unit}</span>
        <span className="w-3" />
        <span className="w-[4.25rem] shrink-0 text-center">Reps</span>
        {showRpe && <span className="w-11 shrink-0 text-center">RPE</span>}
        <span className="w-12 shrink-0" />
      </div>

      <div className="space-y-0.5">
        {block.sets.map((set) => (
          <SetRow
            key={set.id}
            set={set}
            unit={unit}
            showRpe={showRpe}
            onChange={(patch) => void updateSet(set.id, patch)}
            onComplete={() => onComplete(set)}
            onUncomplete={() => void uncompleteSet(set.id)}
            onDelete={() => void deleteSet(set.id)}
          />
        ))}
      </div>

      <div className="mt-1.5 flex gap-1.5">
        <Button
          variant="secondary"
          size="sm"
          className="flex-1"
          onClick={() => void addAnotherSet(workoutId, block.exercise.id)}
        >
          <Plus /> Set
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void addAnotherSet(workoutId, block.exercise.id, "dropset")}
        >
          Dropset
        </Button>
        <Button variant="ghost" size="sm" onClick={onStartRest} aria-label="Start rest timer">
          <Timer />
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setShowNote((v) => !v)} aria-label="Note">
          <MessageSquare />
        </Button>
      </div>

      {showNote && (
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => block.sets[0] && void updateSet(block.sets[0].id, { notes: note || null })}
          placeholder="Felt heavy, left elbow tweaky, bar slipped…"
          rows={2}
          className="mt-1.5 w-full rounded-md bg-secondary/50 p-2 text-sm outline-none focus:ring-2 focus:ring-ring"
        />
      )}

      {/* Options sheet */}
      <Dialog open={menu} onOpenChange={setMenu}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{block.exercise.name}</DialogTitle>
          </DialogHeader>

          <div className="surface grain relative mb-3 overflow-hidden">
            <ExerciseAnimation pattern={block.exercise.movement_pattern} height={180} />
            <span className="eyebrow absolute left-3 top-3">
              {block.exercise.movement_pattern.replace(/_/g, " ")}
            </span>
          </div>

          {block.exercise.demo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={block.exercise.demo_url}
              alt={`${block.exercise.name} demonstration`}
              className="mb-3 max-h-56 w-full rounded-lg object-contain"
            />
          )}

          <MuscleMapWithKey
            primary={block.exercise.primary_muscle}
            secondary={block.exercise.secondary_muscles}
            className="mb-3 rounded-lg bg-secondary/30 p-3"
          />

          <p className="mb-3 text-sm text-muted-foreground">
            {titleCase(block.exercise.equipment)} · {titleCase(block.exercise.movement_pattern)}
          </p>

          {!!block.exercise.form_cues.length && (
            <ul className="mb-4 space-y-1.5 text-sm">
              {block.exercise.form_cues.map((cue, i) => (
                <li key={i} className="flex gap-2">
                  <span className="text-primary">·</span>
                  <span>{cue}</span>
                </li>
              ))}
            </ul>
          )}

          <Button
            variant="ghost"
            className="w-full justify-start text-destructive"
            onClick={async () => {
              await removeExerciseFromWorkout(workoutId, block.exercise.id);
              setMenu(false);
            }}
          >
            <X /> Remove from workout
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
