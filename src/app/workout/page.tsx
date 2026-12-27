"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { CalendarDays, ListPlus, Play, Zap } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Empty } from "@/components/empty";
import { useSession } from "@/hooks/use-session";
import { getActiveWorkoutId, startWorkout } from "@/lib/workouts";
import { todaysRoutine } from "@/lib/routines";
import type { Routine } from "@/lib/types";

const DAY_LABEL = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** Start screen: resume, today's routine, any routine, or an empty session. */
export default function WorkoutPage() {
  const router = useRouter();
  const { user } = useSession();
  const [activeId, setActiveId] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    void getActiveWorkoutId().then(setActiveId);
  }, []);

  const today = useLiveQuery(() => todaysRoutine(), []);
  const routines = useLiveQuery(
    () => db.routines.filter((r) => !r.deleted_at).sortBy("order_index"),
    [],
    [] as Routine[],
  );

  const begin = async (routineId?: string | null) => {
    if (!user || starting) return;
    setStarting(true);
    const id = await startWorkout({ userId: user.id, routineId: routineId ?? null });
    router.push(`/workout/active?id=${id}`);
  };

  return (
    <div className="page">
      <PageHeader title="Workout" subtitle="Pick a session and go" />

      {activeId && (
        <Card className="mb-4 border-primary bg-primary/[0.08]">
          <CardContent className="flex items-center gap-3 pt-4">
            <div className="flex-1">
              <p className="font-semibold">Workout in progress</p>
              <p className="text-sm text-muted-foreground">Pick up where you left off.</p>
            </div>
            <Button asChild>
              <Link href={`/workout/active?id=${activeId}`}>Resume</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {today && (
        <Card className="mb-3">
          <CardContent className="pt-4">
            <Badge className="mb-2">Scheduled today</Badge>
            <p className="text-lg font-bold">{today.name}</p>
            <RoutinePreview routineId={today.id} />
            <Button size="lg" className="mt-3 w-full" disabled={starting} onClick={() => begin(today.id)}>
              <Play /> Start {today.name}
            </Button>
          </CardContent>
        </Card>
      )}

      <Button
        variant="outline"
        size="lg"
        className="mb-5 w-full"
        disabled={starting}
        onClick={() => begin(null)}
      >
        <Zap /> Empty workout
      </Button>

      <h2 className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
        Your routines
      </h2>

      {!routines?.length ? (
        <Empty
          icon={ListPlus}
          title="No routines yet"
          body="Install a proven template — PPL, Upper/Lower, 5/3/1 — or build your own."
          action={
            <Button asChild>
              <Link href="/routines">Browse templates</Link>
            </Button>
          }
        />
      ) : (
        <ul className="space-y-2">
          {routines.map((r) => (
            <li key={r.id}>
              <Card>
                <CardContent className="flex items-center gap-3 pt-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold">{r.name}</p>
                    <RoutinePreview routineId={r.id} />
                    {!!r.days_of_week.length && (
                      <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                        <CalendarDays className="size-3" />
                        {r.days_of_week.map((d) => DAY_LABEL[d]).join(" · ")}
                      </p>
                    )}
                  </div>
                  <Button variant="secondary" size="icon" disabled={starting} onClick={() => begin(r.id)} aria-label={`Start ${r.name}`}>
                    <Play />
                  </Button>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <Button asChild variant="ghost" className="mt-4 w-full">
        <Link href="/routines">Manage routines</Link>
      </Button>
    </div>
  );
}

function RoutinePreview({ routineId }: { routineId: string }) {
  const names = useLiveQuery(async () => {
    const items = await db.routine_exercises.where("routine_id").equals(routineId).sortBy("order_index");
    const out: string[] = [];
    for (const it of items.slice(0, 4)) {
      const ex = await db.exercises.get(it.exercise_id);
      if (ex) out.push(ex.name);
    }
    return { names: out, total: items.length };
  }, [routineId]);

  if (!names) return null;
  const extra = names.total - names.names.length;
  return (
    <p className="truncate text-sm text-muted-foreground">
      {names.names.join(" · ")}
      {extra > 0 ? ` +${extra}` : ""}
    </p>
  );
}
