"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Plus, Search } from "lucide-react";
import { db, nowISO, put, uid } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSession } from "@/hooks/use-session";
import { MuscleMapWithKey } from "@/components/muscle-map";
import { ExerciseAnimation } from "@/components/exercise-animation";
import { slugify, titleCase } from "@/lib/utils";
import type { Equipment, Exercise, MovementPattern, MuscleGroup } from "@/lib/types";

const MUSCLES: MuscleGroup[] = [
  "chest", "back", "lats", "traps", "shoulders", "biceps", "triceps", "forearms",
  "quads", "hamstrings", "glutes", "calves", "abs", "obliques", "neck", "full_body",
];
const EQUIPMENT: Equipment[] = [
  "barbell", "dumbbell", "machine", "cable", "smith", "kettlebell", "bodyweight", "band", "plate", "other",
];
const PATTERNS: MovementPattern[] = [
  "horizontal_push", "vertical_push", "horizontal_pull", "vertical_pull",
  "squat", "hinge", "lunge", "carry", "isolation", "core", "cardio",
];

export default function ExercisesPage() {
  const { user } = useSession();
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState<Exercise | null>(null);
  const [newOpen, setNewOpen] = useState(false);

  const exercises = useLiveQuery(
    () => db.exercises.filter((e) => !e.deleted_at).toArray(),
    [],
    [] as Exercise[],
  );

  const grouped = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = (exercises ?? [])
      .filter((e) => (needle ? e.name.toLowerCase().includes(needle) : true))
      .sort((a, b) => a.name.localeCompare(b.name));

    const map = new Map<string, Exercise[]>();
    for (const e of list) {
      const key = e.primary_muscle;
      const arr = map.get(key) ?? [];
      arr.push(e);
      map.set(key, arr);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [exercises, q]);

  return (
    <div className="page">
      <PageHeader
        title="Exercises"
        subtitle={`${exercises?.length ?? 0} in your library`}
        back="/me"
        action={
          <Button size="icon-sm" variant="secondary" onClick={() => setNewOpen(true)} aria-label="Add custom exercise">
            <Plus />
          </Button>
        }
      />

      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="pl-9" />
      </div>

      {grouped.map(([muscle, list]) => (
        <section key={muscle} className="mb-4">
          <h2 className="mb-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            {titleCase(muscle)}
          </h2>
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {list.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => setDetail(e)}
                  className="flex w-full items-center gap-2 p-3 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{e.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {titleCase(e.equipment)} · {titleCase(e.movement_pattern)}
                    </p>
                  </div>
                  {e.is_custom && <Badge variant="outline">Custom</Badge>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}

      {/* Detail */}
      <Dialog open={!!detail} onOpenChange={(v) => !v && setDetail(null)}>
        <DialogContent className="max-h-[85dvh]">
          <DialogHeader>
            <DialogTitle>{detail?.name}</DialogTitle>
          </DialogHeader>
          <div className="overflow-y-auto">
            {detail && (
              <div className="surface grain relative mb-3 overflow-hidden">
                <ExerciseAnimation pattern={detail.movement_pattern} height={190} />
                <span className="eyebrow absolute left-3 top-3">
                  {detail.movement_pattern.replace(/_/g, " ")}
                </span>
              </div>
            )}
            {detail?.demo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={detail.demo_url}
                alt={`${detail.name} demonstration`}
                className="mb-3 max-h-64 w-full rounded-lg object-contain"
              />
            )}
            {detail && (
              <MuscleMapWithKey
                primary={detail.primary_muscle}
                secondary={detail.secondary_muscles}
                className="mb-3 rounded-lg bg-secondary/30 p-3"
              />
            )}
            <div className="mb-3 flex flex-wrap gap-1.5">
              <Badge variant="outline">{titleCase(detail?.equipment ?? "")}</Badge>
              <Badge variant="outline">{titleCase(detail?.movement_pattern ?? "")}</Badge>
            </div>
            {!!detail?.form_cues.length && (
              <>
                <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  Form cues
                </p>
                <ul className="space-y-1.5 text-sm">
                  {detail.form_cues.map((c, i) => (
                    <li key={i} className="flex gap-2">
                      <span className="text-primary">·</span>
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Custom exercise */}
      <CustomExerciseDialog open={newOpen} onOpenChange={setNewOpen} userId={user?.id ?? null} />
    </div>
  );
}

function CustomExerciseDialog({
  open,
  onOpenChange,
  userId,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  userId: string | null;
}) {
  const [name, setName] = useState("");
  const [muscle, setMuscle] = useState<MuscleGroup>("chest");
  const [equipment, setEquipment] = useState<Equipment>("barbell");
  const [pattern, setPattern] = useState<MovementPattern>("isolation");
  const [cues, setCues] = useState("");

  const save = async () => {
    if (!userId || !name.trim()) return;
    await put("exercises", {
      id: uid(),
      user_id: userId,
      name: name.trim(),
      slug: slugify(name),
      primary_muscle: muscle,
      secondary_muscles: [],
      equipment,
      movement_pattern: pattern,
      demo_url: null,
      form_cues: cues
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean),
      is_custom: true,
      source: "custom",
      external_id: null,
      updated_at: nowISO(),
      deleted_at: null,
    });
    setName("");
    setCues("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88dvh]">
        <DialogHeader>
          <DialogTitle>Custom exercise</DialogTitle>
        </DialogHeader>

        <div className="space-y-3 overflow-y-auto">
          <div className="space-y-1.5">
            <Label htmlFor="ex-name">Name</Label>
            <Input id="ex-name" autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label>Primary muscle</Label>
            <Select value={muscle} onValueChange={(v) => setMuscle(v as MuscleGroup)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {MUSCLES.map((m) => (
                  <SelectItem key={m} value={m}>{titleCase(m)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Equipment</Label>
            <Select value={equipment} onValueChange={(v) => setEquipment(v as Equipment)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {EQUIPMENT.map((m) => (
                  <SelectItem key={m} value={m}>{titleCase(m)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Movement pattern</Label>
            <Select value={pattern} onValueChange={(v) => setPattern(v as MovementPattern)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {PATTERNS.map((m) => (
                  <SelectItem key={m} value={m}>{titleCase(m)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cues">Form cues (one per line)</Label>
            <textarea
              id="cues"
              rows={3}
              value={cues}
              onChange={(e) => setCues(e.target.value)}
              className="w-full rounded-lg bg-secondary/40 p-3 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>

        <Button size="lg" className="mt-3 w-full" disabled={!name.trim()} onClick={save}>
          Save exercise
        </Button>
      </DialogContent>
    </Dialog>
  );
}
