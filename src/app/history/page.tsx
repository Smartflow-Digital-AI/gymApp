"use client";

import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { format, parseISO } from "date-fns";
import { CalendarCheck, ChevronRight, Trophy } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Empty } from "@/components/empty";
import { Button } from "@/components/ui/button";
import { useProfile } from "@/hooks/use-profile";
import { humanDuration } from "@/lib/utils";

export default function HistoryPage() {
  const profile = useProfile();
  const unit = profile?.weight_unit ?? "kg";

  const workouts = useLiveQuery(async () => {
    const list = await db.workouts
      .filter((w) => !w.deleted_at && !!w.finished_at)
      .toArray();
    return list.sort((a, b) => (b.finished_at ?? "").localeCompare(a.finished_at ?? ""));
  }, []);

  const grouped = (workouts ?? []).reduce<Record<string, typeof workouts>>((acc, w) => {
    const key = format(parseISO(w.finished_at!), "MMMM yyyy");
    (acc[key] ??= [])!.push(w);
    return acc;
  }, {});

  return (
    <div className="page">
      <PageHeader title="History" subtitle={`${workouts?.length ?? 0} sessions logged`} />

      {workouts && workouts.length === 0 && (
        <Empty
          icon={CalendarCheck}
          title="Nothing logged yet"
          body="Finish a workout and it'll show up here."
          action={
            <Button asChild>
              <Link href="/workout">Start a workout</Link>
            </Button>
          }
        />
      )}

      {Object.entries(grouped).map(([month, list]) => (
        <section key={month} className="mb-5">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {month}
          </h2>
          <ul className="space-y-2">
            {(list ?? []).map((w) => (
              <li key={w.id}>
                <Link href={`/history/${w.id}`}>
                  <Card className="transition-colors active:bg-secondary/50">
                    <CardContent className="flex items-center gap-3 pt-4">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{w.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {format(parseISO(w.finished_at!), "EEE d MMM · HH:mm")} ·{" "}
                          {humanDuration(
                            new Date(w.finished_at!).getTime() - new Date(w.started_at).getTime(),
                          )}
                        </p>
                        <p className="num mt-1 text-sm text-muted-foreground">
                          {w.total_sets} sets · {w.total_volume_kg.toLocaleString()} {unit}
                        </p>
                      </div>
                      <PrCount workoutId={w.id} />
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                    </CardContent>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function PrCount({ workoutId }: { workoutId: string }) {
  const count = useLiveQuery(
    () => db.personal_records.filter((p) => p.workout_id === workoutId).count(),
    [workoutId],
    0,
  );
  if (!count) return null;
  return (
    <span className="flex shrink-0 items-center gap-1 text-sm font-semibold text-primary">
      <Trophy className="size-4" /> {count}
    </span>
  );
}
