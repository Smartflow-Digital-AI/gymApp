"use client";

import { use } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { format, parseISO } from "date-fns";
import { Repeat2, Trash2, Trophy } from "lucide-react";
import { useRouter } from "next/navigation";
import { db, remove } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Stat } from "@/components/stat";
import { SessionCoverage } from "@/components/session-coverage";
import { useProfile } from "@/hooks/use-profile";
import { useSession } from "@/hooks/use-session";
import { startWorkout } from "@/lib/workouts";
import { fmtWeight, humanDuration } from "@/lib/utils";

export default function WorkoutDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const profile = useProfile();
  const { user } = useSession();
  const unit = profile?.weight_unit ?? "kg";

  const data = useLiveQuery(async () => {
    const workout = await db.workouts.get(id);
    if (!workout) return null;
    const sets = await db.workout_sets.where("workout_id").equals(id).toArray();
    const byExercise = new Map<string, typeof sets>();
    const ordered = sets.sort(
      (a, b) => a.exercise_order - b.exercise_order || a.set_index - b.set_index,
    );
    for (const s of ordered) {
      const list = byExercise.get(s.exercise_id) ?? [];
      list.push(s);
      byExercise.set(s.exercise_id, list);
    }
    const blocks = [];
    for (const [exerciseId, list] of byExercise) {
      const exercise = await db.exercises.get(exerciseId);
      blocks.push({ exercise, sets: list });
    }
    return { workout, blocks };
  }, [id]);

  if (data === null) {
    return <div className="page pt-20 text-center text-muted-foreground">Workout not found.</div>;
  }
  if (!data) return <div className="page pt-20 text-center text-muted-foreground">Loading…</div>;

  const { workout, blocks } = data;
  const duration = workout.finished_at
    ? new Date(workout.finished_at).getTime() - new Date(workout.started_at).getTime()
    : 0;

  return (
    <div className="page">
      <PageHeader
        title={workout.name}
        subtitle={format(parseISO(workout.finished_at ?? workout.started_at), "EEEE d MMMM, HH:mm")}
        back="/history"
      />

      <div className="mb-4 grid grid-cols-3 gap-2">
        <Stat label="Duration" value={humanDuration(duration)} />
        <Stat label="Sets" value={workout.total_sets} />
        <Stat
          label="Volume"
          value={Math.round(workout.total_volume_kg / 100) / 10}
          unit={`t ${unit}`}
        />
      </div>

      <Card className="mb-3">
        <CardContent className="pt-4">
          <SessionCoverage
            exerciseIds={blocks.map((b) => b.exercise?.id).filter(Boolean) as string[]}
            height={190}
          />
        </CardContent>
      </Card>

      <div className="space-y-2">
        {blocks.map(({ exercise, sets }) => (
          <Card key={exercise?.id ?? Math.random()}>
            <CardContent className="pt-4">
              <p className="mb-2 font-semibold">{exercise?.name ?? "Deleted exercise"}</p>
              <ul className="space-y-1">
                {sets.map((s) => (
                  <li key={s.id} className="flex items-center gap-2 text-sm">
                    <span className="num w-6 text-muted-foreground">{s.set_index + 1}</span>
                    <span className="num font-semibold">
                      {fmtWeight(s.weight_kg, unit)} {unit} × {s.reps}
                    </span>
                    {s.rpe != null && (
                      <span className="num text-xs text-muted-foreground">RPE {s.rpe}</span>
                    )}
                    {s.set_type !== "normal" && <Badge variant="secondary">{s.set_type}</Badge>}
                    {s.is_pr && <Trophy className="size-3.5 text-primary" />}
                    <span className="num ml-auto text-xs text-muted-foreground">
                      {s.est_1rm > 0 ? `e1RM ${fmtWeight(s.est_1rm, unit)}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
              {sets[0]?.notes && (
                <p className="mt-2 rounded-md bg-secondary/50 p-2 text-sm text-muted-foreground">
                  {sets[0].notes}
                </p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      <Button
        className="mt-4 w-full"
        size="lg"
        onClick={async () => {
          if (!user) return;
          const newId = await startWorkout({
            userId: user.id,
            routineId: workout.routine_id,
            name: workout.name,
          });
          router.push(`/workout/active?id=${newId}`);
        }}
      >
        <Repeat2 /> Repeat this workout
      </Button>

      <Button
        variant="ghost"
        className="mt-2 w-full text-destructive"
        onClick={async () => {
          if (!confirm("Delete this workout from your history?")) return;
          await remove("workouts", workout.id);
          router.replace("/history");
        }}
      >
        <Trash2 /> Delete
      </Button>
    </div>
  );
}
