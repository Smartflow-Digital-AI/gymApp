"use client";

import { use, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Link2, Plus, Trash2 } from "lucide-react";
import { db, put, remove } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ExercisePicker } from "@/components/exercise-picker";
import { SessionCoverage } from "@/components/session-coverage";
import { addExerciseToRoutine } from "@/lib/routines";
import { cn } from "@/lib/utils";
import type { Exercise, RoutineExercise } from "@/lib/types";

const DAY_LABEL = ["S", "M", "T", "W", "T", "F", "S"];

export default function RoutineEditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [picker, setPicker] = useState(false);

  const routine = useLiveQuery(() => db.routines.get(id), [id]);
  const items = useLiveQuery(
    async () => {
      const rows = await db.routine_exercises.where("routine_id").equals(id).sortBy("order_index");
      const out: { row: RoutineExercise; exercise: Exercise | undefined }[] = [];
      for (const row of rows) out.push({ row, exercise: await db.exercises.get(row.exercise_id) });
      return out;
    },
    [id],
    [],
  );

  if (routine === undefined) {
    return <div className="page pt-20 text-center text-muted-foreground">Loading…</div>;
  }
  if (!routine) {
    return <div className="page pt-20 text-center text-muted-foreground">Routine not found.</div>;
  }

  const toggleDay = async (day: number) => {
    const days = routine.days_of_week.includes(day)
      ? routine.days_of_week.filter((d) => d !== day)
      : [...routine.days_of_week, day].sort();
    await put("routines", { ...routine, days_of_week: days });
  };

  return (
    <div className="page">
      <PageHeader title={routine.name} subtitle="Routine" back="/routines" />

      <Card className="mb-3">
        <CardContent className="pt-4">
          <Label className="mb-2 block">Scheduled days</Label>
          <div className="flex gap-1.5">
            {DAY_LABEL.map((label, day) => (
              <button
                key={day}
                type="button"
                onClick={() => void toggleDay(day)}
                className={cn(
                  "flex size-11 items-center justify-center rounded-lg text-sm font-semibold",
                  routine.days_of_week.includes(day)
                    ? "bg-primary text-primary-foreground"
                    : "bg-secondary text-muted-foreground",
                )}
                aria-pressed={routine.days_of_week.includes(day)}
              >
                {label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {!!items?.length && (
        <Card className="mb-3">
          <CardContent className="pt-4">
            <SessionCoverage exerciseIds={items.map((i) => i.row.exercise_id)} height={190} />
          </CardContent>
        </Card>
      )}

      <div className="space-y-2">
        {items?.map(({ row, exercise }, i) => {
          const prev = items[i - 1];
          const inSuperset =
            row.superset_group != null && prev?.row.superset_group === row.superset_group;
          return (
            <div key={row.id}>
              {inSuperset && (
                <div className="mb-1 flex items-center gap-1.5 pl-1 text-[11px] font-semibold uppercase tracking-wide text-primary">
                  <Link2 className="size-3" /> superset
                </div>
              )}
              <Card>
                <CardContent className="pt-4">
                  <div className="mb-2 flex items-start gap-2">
                    <p className="min-w-0 flex-1 truncate font-semibold">
                      {exercise?.name ?? "Missing exercise"}
                    </p>
                    <button
                      type="button"
                      onClick={() => void remove("routine_exercises", row.id, false)}
                      aria-label="Remove exercise"
                      className="rounded-md p-1.5 text-muted-foreground"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-2">
                    <NumField
                      label="Sets"
                      value={row.target_sets}
                      onCommit={(v) => put("routine_exercises", { ...row, target_sets: v })}
                    />
                    <NumField
                      label="Reps"
                      value={row.target_reps_low}
                      onCommit={(v) => put("routine_exercises", { ...row, target_reps_low: v })}
                    />
                    <NumField
                      label="to"
                      value={row.target_reps_high}
                      onCommit={(v) => put("routine_exercises", { ...row, target_reps_high: v })}
                    />
                    <NumField
                      label="Rest s"
                      value={row.rest_seconds}
                      onCommit={(v) => put("routine_exercises", { ...row, rest_seconds: v })}
                    />
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    className="mt-2"
                    onClick={() =>
                      void put("routine_exercises", {
                        ...row,
                        superset_group: row.superset_group == null ? 1 : null,
                      })
                    }
                  >
                    <Link2 />
                    {row.superset_group == null ? "Mark as superset" : "Unlink superset"}
                  </Button>
                </CardContent>
              </Card>
            </div>
          );
        })}
      </div>

      <Button variant="outline" size="lg" className="mt-4 w-full" onClick={() => setPicker(true)}>
        <Plus /> Add exercise
      </Button>

      <ExercisePicker
        open={picker}
        onOpenChange={setPicker}
        multi
        onPick={async (list) => {
          for (const ex of list) await addExerciseToRoutine(id, ex.id);
        }}
      />
    </div>
  );
}

function NumField({
  label,
  value,
  onCommit,
}: {
  label: string;
  value: number;
  onCommit: (v: number) => void | Promise<unknown>;
}) {
  const [local, setLocal] = useState(String(value));
  return (
    <div className="space-y-1">
      <Label htmlFor={`${label}-${value}`}>{label}</Label>
      <Input
        id={`${label}-${value}`}
        inputMode="numeric"
        value={local}
        onChange={(e) => setLocal(e.target.value.replace(/\D/g, ""))}
        onBlur={() => onCommit(parseInt(local, 10) || 0)}
        className="num h-11 px-1 text-center"
      />
    </div>
  );
}
