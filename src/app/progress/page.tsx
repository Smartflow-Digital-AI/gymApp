"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { useSearchParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { Camera, Plus, Ruler, Scale, Trophy } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Stat } from "@/components/stat";
import { WeightTrendChart } from "@/components/charts/weight-trend-chart";
import { StrengthChart, type StrengthPoint } from "@/components/charts/strength-chart";
import { VolumeChart, type MuscleVolume } from "@/components/charts/volume-chart";
import { MuscleMap, VolumeMapLegend, setsToIntensity, type Highlights } from "@/components/muscle-map";
import { useProfile } from "@/hooks/use-profile";
import { useSession } from "@/hooks/use-session";
import { logBodyMetric, MEASUREMENT_FIELDS } from "@/lib/metrics";
import { startOfWeekISO, volumeByMuscle, weightTrend, weeklyRateKg } from "@/lib/calc";
import { fmtWeight, fromDisplayWeight, todayISO } from "@/lib/utils";
import type { Exercise, MuscleGroup, PersonalRecord, WorkoutSet } from "@/lib/types";

export default function ProgressPage() {
  return (
    <Suspense fallback={<div className="page pt-20 text-center text-muted-foreground">Loading…</div>}>
      <Progress />
    </Suspense>
  );
}

function Progress() {
  const params = useSearchParams();
  const profile = useProfile();
  const unit = profile?.weight_unit ?? "kg";
  const [logOpen, setLogOpen] = useState(params.get("log") === "weight");

  const metrics = useLiveQuery(() => db.body_metrics.orderBy("measured_on").toArray(), [], []);
  const trend = useMemo(() => weightTrend(metrics ?? []), [metrics]);
  const latest = trend[trend.length - 1];
  const rate = weeklyRateKg(trend);
  const latestMeasure = (metrics ?? [])[(metrics?.length ?? 1) - 1];

  return (
    <div className="page">
      <PageHeader
        title="Progress"
        subtitle="Weight, strength, volume"
        action={
          <Button size="icon-sm" variant="secondary" onClick={() => setLogOpen(true)} aria-label="Log weight">
            <Plus />
          </Button>
        }
      />

      <Tabs defaultValue="body">
        <TabsList>
          <TabsTrigger value="body">Body</TabsTrigger>
          <TabsTrigger value="strength">Strength</TabsTrigger>
          <TabsTrigger value="volume">Volume</TabsTrigger>
        </TabsList>

        {/* ---------------- Body ---------------- */}
        <TabsContent value="body" className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Stat
              label="Trend weight"
              value={latest?.trend != null ? fmtWeight(latest.trend, unit) : "—"}
              unit={unit}
              sub="7-day average"
              tone="primary"
            />
            <Stat
              label="Rate"
              value={rate != null ? `${rate > 0 ? "+" : ""}${rate}` : "—"}
              unit={`${unit}/wk`}
              sub={rate == null ? "Need ~2 weeks of data" : rate < 0 ? "Losing" : rate > 0 ? "Gaining" : "Holding"}
            />
          </div>

          <Card>
            <CardHeader className="pb-0">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                <Scale className="size-4" /> Body weight
              </CardTitle>
            </CardHeader>
            <CardContent className="px-1">
              <WeightTrendChart metrics={metrics ?? []} unit={unit} height={210} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-1">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                <Ruler className="size-4" /> Measurements
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 pt-0">
              {MEASUREMENT_FIELDS.map((f) => {
                const value = latestMeasure?.[f.key];
                return (
                  <div key={f.key} className="flex items-baseline justify-between">
                    <span className="text-sm text-muted-foreground">{f.label}</span>
                    <span className="num font-semibold">
                      {value != null ? `${value} cm` : "—"}
                    </span>
                  </div>
                );
              })}
              <Button variant="secondary" className="mt-2 w-full" onClick={() => setLogOpen(true)}>
                Update measurements
              </Button>
            </CardContent>
          </Card>

          <Button asChild variant="outline" size="lg" className="w-full">
            <Link href="/photos">
              <Camera /> Progress photos
            </Link>
          </Button>
        </TabsContent>

        {/* ---------------- Strength ---------------- */}
        <TabsContent value="strength">
          <StrengthTab unit={unit} />
        </TabsContent>

        {/* ---------------- Volume ---------------- */}
        <TabsContent value="volume">
          <VolumeTab />
        </TabsContent>
      </Tabs>

      <LogMetricsDialog open={logOpen} onOpenChange={setLogOpen} unit={unit} />
    </div>
  );
}

/* ------------------------------------------------------------------ */

function StrengthTab({ unit }: { unit: "kg" | "lb" }) {
  const exercises = useLiveQuery(async () => {
    // Only exercises that actually have logged sets — no empty dropdown entries.
    const sets = await db.workout_sets.filter((s) => s.is_complete).toArray();
    const ids = Array.from(new Set(sets.map((s) => s.exercise_id)));
    const list: Exercise[] = [];
    for (const id of ids) {
      const ex = await db.exercises.get(id);
      if (ex) list.push(ex);
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [], [] as Exercise[]);

  const [selected, setSelected] = useState<string | null>(null);
  const exerciseId = selected ?? exercises?.[0]?.id ?? null;

  const series = useLiveQuery(async () => {
    if (!exerciseId) return [] as StrengthPoint[];
    const sets = await db.workout_sets
      .where("exercise_id")
      .equals(exerciseId)
      .filter((s) => s.is_complete && s.set_type !== "warmup")
      .toArray();

    const byDay = new Map<string, WorkoutSet[]>();
    for (const s of sets) {
      const day = (s.completed_at ?? s.updated_at).slice(0, 10);
      const list = byDay.get(day) ?? [];
      list.push(s);
      byDay.set(day, list);
    }

    return Array.from(byDay.entries())
      .map(([date, list]) => {
        const best = list.reduce((a, b) => (b.est_1rm > a.est_1rm ? b : a));
        return {
          date,
          e1rm: Math.round(best.est_1rm * 10) / 10,
          topWeight: Math.round(best.weight_kg * 10) / 10,
          topReps: best.reps,
        };
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [exerciseId], [] as StrengthPoint[]);

  const prs = useLiveQuery(
    () =>
      exerciseId
        ? db.personal_records.where("exercise_id").equals(exerciseId).toArray()
        : Promise.resolve([] as PersonalRecord[]),
    [exerciseId],
    [] as PersonalRecord[],
  );

  if (!exercises?.length) {
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        Log a few sets and your strength curves appear here.
      </p>
    );
  }

  const best = (kind: string) =>
    (prs ?? []).filter((p) => p.kind === kind).reduce((a, p) => Math.max(a, p.value), 0);

  return (
    <div className="space-y-3">
      <Select value={exerciseId ?? undefined} onValueChange={setSelected}>
        <SelectTrigger>
          <SelectValue placeholder="Pick an exercise" />
        </SelectTrigger>
        <SelectContent>
          {exercises.map((e) => (
            <SelectItem key={e.id} value={e.id}>
              {e.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

      <div className="grid grid-cols-3 gap-2">
        <Stat label="Est. 1RM" value={best("e1rm") ? fmtWeight(best("e1rm"), unit) : "—"} unit={unit} tone="primary" />
        <Stat label="Top weight" value={best("weight") ? fmtWeight(best("weight"), unit) : "—"} unit={unit} />
        <Stat label="Most reps" value={best("reps") || "—"} />
      </div>

      <Card>
        <CardHeader className="pb-0">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            <Trophy className="size-4" /> Estimated 1RM
          </CardTitle>
        </CardHeader>
        <CardContent className="px-1">
          <StrengthChart points={series ?? []} unit={unit} height={210} />
        </CardContent>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function VolumeTab() {
  const [weeksBack, setWeeksBack] = useState(0);

  const data = useLiveQuery(async () => {
    const weekStart = startOfWeekISO(new Date(Date.now() - weeksBack * 7 * 86400000));
    const weekEnd = new Date(new Date(weekStart + "T00:00:00").getTime() + 7 * 86400000)
      .toISOString()
      .slice(0, 10);

    const sets = await db.workout_sets
      .filter(
        (s) =>
          s.is_complete &&
          !!s.completed_at &&
          s.completed_at.slice(0, 10) >= weekStart &&
          s.completed_at.slice(0, 10) < weekEnd,
      )
      .toArray();

    const exercises = await db.exercises.toArray();
    const map = new Map(
      exercises.map((e) => [e.id, { primary: e.primary_muscle, secondary: e.secondary_muscles }]),
    );

    const byMuscle = volumeByMuscle(sets, map);
    const rows: MuscleVolume[] = Object.entries(byMuscle).map(([muscle, sets]) => ({
      muscle,
      sets: Math.round(sets * 2) / 2,
    }));

    return {
      weekStart,
      rows,
      totalSets: sets.filter((s) => s.set_type !== "warmup").length,
      totalVolume: sets.reduce((a, s) => a + (s.set_type === "warmup" ? 0 : s.weight_kg * s.reps), 0),
    };
  }, [weeksBack]);

  // Same numbers as the bar chart below, mapped onto the body. The bars stay —
  // they're the readable version of this, and the map can't show you a count.
  const heatmap: Highlights = {};
  for (const row of data?.rows ?? []) {
    heatmap[row.muscle as MuscleGroup] = setsToIntensity(row.sets);
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={() => setWeeksBack((w) => w + 1)}>
          ← Earlier
        </Button>
        <span className="text-sm font-medium">
          {data ? `Week of ${format(parseISO(data.weekStart), "d MMM")}` : "…"}
        </span>
        <Button
          variant="ghost"
          size="sm"
          disabled={weeksBack === 0}
          onClick={() => setWeeksBack((w) => Math.max(0, w - 1))}
        >
          Later →
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Stat label="Hard sets" value={data?.totalSets ?? 0} tone="primary" />
        <Stat label="Volume" value={Math.round((data?.totalVolume ?? 0)).toLocaleString()} unit="kg" />
      </div>

      <Card>
        <CardHeader className="pb-1">
          <CardTitle className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            What you hit
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-1">
          <MuscleMap highlights={heatmap} height={210} />
          <VolumeMapLegend className="mt-3" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-0">
          <CardTitle className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
            Sets per muscle
          </CardTitle>
        </CardHeader>
        <CardContent className="px-1 pb-2">
          <VolumeChart data={data?.rows ?? []} weeklyTarget={10} />
          <p className="px-3 pt-1 text-[11px] text-muted-foreground">
            Lit bars hit 10+ hard sets. Secondary muscles count half a set.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function LogMetricsDialog({
  open,
  onOpenChange,
  unit,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  unit: "kg" | "lb";
}) {
  const { user } = useSession();
  const today = useLiveQuery(
    () => db.body_metrics.where("measured_on").equals(todayISO()).first(),
    [],
  );

  const [weight, setWeight] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});

  const save = async () => {
    if (!user) return;
    const patch: Record<string, number | null> = {};
    if (weight) patch.weight_kg = fromDisplayWeight(parseFloat(weight), unit);
    for (const f of MEASUREMENT_FIELDS) {
      const v = fields[f.key];
      if (v) patch[f.key] = parseFloat(v);
    }
    await logBodyMetric(user.id, patch);
    setWeight("");
    setFields({});
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Log today</DialogTitle>
        </DialogHeader>

        <div className="space-y-3 overflow-y-auto">
          <div className="space-y-1.5">
            <Label htmlFor="bw">Body weight ({unit})</Label>
            <Input
              id="bw"
              inputMode="decimal"
              autoFocus
              placeholder={
                today?.weight_kg != null ? fmtWeight(today.weight_kg, unit) : "Weigh in first thing, after the loo"
              }
              value={weight}
              onChange={(e) => setWeight(e.target.value.replace(/[^\d.]/g, ""))}
              className="num text-center text-2xl font-bold"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            {MEASUREMENT_FIELDS.map((f) => (
              <div key={f.key} className="space-y-1.5">
                <Label htmlFor={f.key}>{f.label} (cm)</Label>
                <Input
                  id={f.key}
                  inputMode="decimal"
                  placeholder={today?.[f.key] != null ? String(today[f.key]) : "—"}
                  value={fields[f.key] ?? ""}
                  onChange={(e) =>
                    setFields((prev) => ({ ...prev, [f.key]: e.target.value.replace(/[^\d.]/g, "") }))
                  }
                  className="num text-center"
                />
              </div>
            ))}
          </div>

          {today && (
            <Badge variant="secondary" className="w-full justify-center py-1.5">
              Already logged today — saving overwrites it
            </Badge>
          )}
        </div>

        <Button size="lg" className="mt-3 w-full" onClick={save}>
          Save
        </Button>
      </DialogContent>
    </Dialog>
  );
}
