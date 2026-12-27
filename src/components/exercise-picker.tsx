"use client";

import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Search, Plus, Check } from "lucide-react";
import { db } from "@/lib/db";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Badge } from "./ui/badge";
import { cn, titleCase } from "@/lib/utils";
import type { Equipment, Exercise, MuscleGroup } from "@/lib/types";

const MUSCLES: (MuscleGroup | "all")[] = [
  "all", "chest", "back", "lats", "shoulders", "biceps", "triceps",
  "quads", "hamstrings", "glutes", "calves", "abs", "traps", "forearms",
];

const EQUIPMENT: (Equipment | "all")[] = [
  "all", "barbell", "dumbbell", "machine", "cable", "bodyweight", "kettlebell", "band", "smith",
];

/**
 * Exercise search. Filters are chips, not dropdowns — one tap each,
 * all reachable with a thumb.
 */
export function ExercisePicker({
  open,
  onOpenChange,
  onPick,
  multi = false,
  title = "Add exercise",
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onPick: (exercises: Exercise[]) => void;
  multi?: boolean;
  title?: string;
}) {
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<MuscleGroup | "all">("all");
  const [equipment, setEquipment] = useState<Equipment | "all">("all");
  const [selected, setSelected] = useState<Record<string, Exercise>>({});

  const exercises = useLiveQuery(
    () => db.exercises.filter((e) => !e.deleted_at).toArray(),
    [],
    [] as Exercise[],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (exercises ?? [])
      .filter((e) => (muscle === "all" ? true : e.primary_muscle === muscle || e.secondary_muscles.includes(muscle)))
      .filter((e) => (equipment === "all" ? true : e.equipment === equipment))
      .filter((e) => (needle ? e.name.toLowerCase().includes(needle) : true))
      .sort((a, b) => {
        // Custom exercises first, then alphabetical.
        if (a.is_custom !== b.is_custom) return a.is_custom ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .slice(0, 200);
  }, [exercises, q, muscle, equipment]);

  const selectedCount = Object.keys(selected).length;

  const commit = (list: Exercise[]) => {
    onPick(list);
    setSelected({});
    setQ("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[88dvh]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>

        <div className="relative mb-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search exercises"
            className="pl-9"
          />
        </div>

        <ChipRow
          items={MUSCLES}
          active={muscle}
          onSelect={(v) => setMuscle(v as MuscleGroup | "all")}
        />
        <ChipRow
          items={EQUIPMENT}
          active={equipment}
          onSelect={(v) => setEquipment(v as Equipment | "all")}
          className="mt-1.5"
        />

        <div className="-mx-1 mt-2 flex-1 overflow-y-auto px-1">
          {filtered.length === 0 && (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Nothing matches. Try clearing a filter, or add a custom exercise.
            </p>
          )}
          <ul className="divide-y divide-border">
            {filtered.map((e) => {
              const isSel = !!selected[e.id];
              return (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (!multi) return commit([e]);
                      setSelected((prev) => {
                        const next = { ...prev };
                        if (next[e.id]) delete next[e.id];
                        else next[e.id] = e;
                        return next;
                      });
                    }}
                    className="flex w-full items-center gap-3 py-3 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{e.name}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {titleCase(e.primary_muscle)} · {titleCase(e.equipment)}
                      </p>
                    </div>
                    {e.is_custom && <Badge variant="outline">Custom</Badge>}
                    {multi && (
                      <span
                        className={cn(
                          "flex size-7 items-center justify-center rounded-md border",
                          isSel ? "border-primary bg-primary text-primary-foreground" : "border-border",
                        )}
                      >
                        {isSel && <Check className="size-4" strokeWidth={3} />}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        {multi && (
          <Button
            size="lg"
            className="mt-3 w-full"
            disabled={selectedCount === 0}
            onClick={() => commit(Object.values(selected))}
          >
            <Plus /> Add {selectedCount || ""} exercise{selectedCount === 1 ? "" : "s"}
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ChipRow({
  items,
  active,
  onSelect,
  className,
}: {
  items: readonly string[];
  active: string;
  onSelect: (v: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("hide-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4", className)}>
      {items.map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onSelect(item)}
          className={cn(
            "shrink-0 rounded-full px-3 py-1.5 text-xs font-medium capitalize transition-colors",
            active === item
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-muted-foreground",
          )}
        >
          {item === "all" ? "All" : titleCase(item)}
        </button>
      ))}
    </div>
  );
}
