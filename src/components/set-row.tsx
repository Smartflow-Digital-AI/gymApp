"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Trash2, Trophy } from "lucide-react";
import { cn, buzz } from "@/lib/utils";
import { Burst } from "./motion";
import type { SetType, WeightUnit, WorkoutSet } from "@/lib/types";
import { toDisplayWeight, fromDisplayWeight } from "@/lib/utils";

const TYPE_LABEL: Record<SetType, string> = {
  normal: "",
  warmup: "W",
  dropset: "D",
  failure: "F",
  amrap: "A",
};

/**
 * One logged set.
 *
 * Layout is fixed-column so the numbers never shift between rows:
 *   [set]  [ weight ]  ×  [ reps ]  [rpe]  [✓]
 *
 * Inputs are uncontrolled while focused (so typing never fights a re-render
 * coming back from Dexie) and re-sync from props on blur.
 */
export function SetRow({
  set,
  unit,
  showRpe,
  onChange,
  onComplete,
  onUncomplete,
  onDelete,
}: {
  set: WorkoutSet;
  unit: WeightUnit;
  showRpe: boolean;
  onChange: (patch: Partial<WorkoutSet>) => void;
  onComplete: () => void;
  onUncomplete: () => void;
  onDelete: () => void;
}) {
  const [weight, setWeight] = useState(() => fmt(toDisplayWeight(set.weight_kg, unit)));
  const [reps, setReps] = useState(() => (set.reps ? String(set.reps) : ""));
  const [rpe, setRpe] = useState(() => (set.rpe != null ? String(set.rpe) : ""));
  const editing = useRef(false);

  useEffect(() => {
    if (editing.current) return;
    setWeight(fmt(toDisplayWeight(set.weight_kg, unit)));
    setReps(set.reps ? String(set.reps) : "");
    setRpe(set.rpe != null ? String(set.rpe) : "");
  }, [set.weight_kg, set.reps, set.rpe, unit]);

  const commitWeight = () => {
    editing.current = false;
    const v = parseFloat(weight);
    onChange({ weight_kg: Number.isFinite(v) ? fromDisplayWeight(v, unit) : 0 });
  };
  const commitReps = () => {
    editing.current = false;
    const v = parseInt(reps, 10);
    onChange({ reps: Number.isFinite(v) ? v : 0 });
  };
  const commitRpe = () => {
    editing.current = false;
    const v = parseFloat(rpe);
    onChange({ rpe: Number.isFinite(v) ? Math.min(10, Math.max(5, v)) : null });
  };

  const [burst, setBurst] = useState(0);

  const toggle = () => {
    buzz(set.is_complete ? 8 : [14, 30, 14]);
    if (!set.is_complete) setBurst((n) => n + 1);
    set.is_complete ? onUncomplete() : onComplete();
  };

  return (
    <div
      className={cn(
        "flex items-center gap-1.5 rounded-lg px-1.5 py-1.5 transition-all duration-300",
        set.is_complete
          ? "bg-primary/[0.07] ring-1 ring-inset ring-primary/15"
          : "bg-transparent ring-1 ring-inset ring-transparent",
      )}
    >
      {/* set number / type */}
      <button
        type="button"
        onClick={() => onChange({ set_type: cycleType(set.set_type) })}
        className={cn(
          "num flex size-9 shrink-0 items-center justify-center rounded-md text-sm font-bold",
          set.set_type === "warmup" && "bg-warn/15 text-warn",
          set.set_type === "dropset" && "bg-fat/15 text-fat",
          set.set_type === "failure" && "bg-destructive/15 text-destructive",
          set.set_type === "amrap" && "bg-protein/15 text-protein",
          set.set_type === "normal" && "bg-secondary text-muted-foreground",
        )}
        aria-label="Change set type"
      >
        {TYPE_LABEL[set.set_type] || set.set_index + 1}
      </button>

      {/* weight */}
      <input
        value={weight}
        onChange={(e) => setWeight(e.target.value.replace(/[^\d.]/g, ""))}
        onFocus={(e) => {
          editing.current = true;
          e.currentTarget.select();
        }}
        onBlur={commitWeight}
        inputMode="decimal"
        enterKeyHint="next"
        placeholder="0"
        aria-label="Weight"
        className="num h-12 min-w-0 flex-1 rounded-md bg-secondary/50 text-center text-xl font-bold outline-none focus:bg-secondary focus:ring-2 focus:ring-ring"
      />

      <span className="shrink-0 text-xs text-muted-foreground">×</span>

      {/* reps */}
      <input
        value={reps}
        onChange={(e) => setReps(e.target.value.replace(/\D/g, ""))}
        onFocus={(e) => {
          editing.current = true;
          e.currentTarget.select();
        }}
        onBlur={commitReps}
        inputMode="numeric"
        enterKeyHint="done"
        placeholder="0"
        aria-label="Reps"
        className="num h-12 w-[4.25rem] shrink-0 rounded-md bg-secondary/50 text-center text-xl font-bold outline-none focus:bg-secondary focus:ring-2 focus:ring-ring"
      />

      {/* rpe */}
      {showRpe && (
        <input
          value={rpe}
          onChange={(e) => setRpe(e.target.value.replace(/[^\d.]/g, ""))}
          onFocus={(e) => {
            editing.current = true;
            e.currentTarget.select();
          }}
          onBlur={commitRpe}
          inputMode="decimal"
          placeholder="–"
          aria-label="RPE"
          className="num h-12 w-11 shrink-0 rounded-md bg-secondary/30 text-center text-sm text-muted-foreground outline-none focus:bg-secondary focus:ring-2 focus:ring-ring"
        />
      )}

      {/* PR marker */}
      {set.is_pr && <Trophy className="size-4 shrink-0 animate-pr-pop text-primary" aria-label="Personal record" />}

      {/* complete */}
      <button
        type="button"
        onClick={toggle}
        aria-label={set.is_complete ? "Mark set incomplete" : "Complete set"}
        aria-pressed={set.is_complete}
        className={cn(
          "relative flex size-12 shrink-0 items-center justify-center rounded-md transition-all active:scale-95",
          set.is_complete
            ? "bg-primary text-primary-foreground shadow-[0_0_18px_-2px_hsl(var(--primary)/0.65)]"
            : "bg-secondary text-muted-foreground",
        )}
      >
        <Check className="size-6" strokeWidth={3} />
        <Burst trigger={burst} />
      </button>

      <button
        type="button"
        onClick={onDelete}
        aria-label="Delete set"
        className="hidden size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary sm:flex"
      >
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}

function cycleType(t: SetType): SetType {
  const order: SetType[] = ["normal", "warmup", "dropset", "failure", "amrap"];
  return order[(order.indexOf(t) + 1) % order.length];
}

function fmt(n: number): string {
  if (!n) return "";
  return String(Math.round(n * 100) / 100);
}
