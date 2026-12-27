"use client";

import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { format, parseISO, subDays } from "date-fns";
import { Barcode, Heart, Loader2, Plus, Search, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { MacroRings } from "@/components/macro-rings";
import { Stat } from "@/components/stat";
import { Empty } from "@/components/empty";
import { useProfile } from "@/hooks/use-profile";
import { useSession } from "@/hooks/use-session";
import { lookupBarcode, macrosFor, searchFoods } from "@/lib/openfoodfacts";
import {
  deleteMeal,
  favouriteMeal,
  logMeal,
  quickLogFood,
  repeatMeal,
  resolveTargets,
  sumMeals,
} from "@/lib/nutrition";
import { todayISO } from "@/lib/utils";
import type { Food, Meal, MealSlot } from "@/lib/types";

const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];

/**
 * Deliberately light. Rings, a day list, favourites, and a product lookup —
 * no recipe builder, no micronutrients, no streak nagging.
 */
export default function NutritionPage() {
  const profile = useProfile();
  const [date, setDate] = useState(todayISO());
  const [addOpen, setAddOpen] = useState(false);
  const [slot, setSlot] = useState<MealSlot>(defaultSlot());

  const meals = useLiveQuery(
    () => db.meals.where("eaten_on").equals(date).filter((m) => !m.deleted_at).toArray(),
    [date],
    [] as Meal[],
  );

  const favourites = useLiveQuery(
    () => db.meals.filter((m) => m.is_favourite_template && !m.deleted_at).toArray(),
    [],
    [] as Meal[],
  );

  const weekMeals = useLiveQuery(async () => {
    const from = format(subDays(parseISO(date), 6), "yyyy-MM-dd");
    return db.meals
      .filter((m) => !m.deleted_at && m.eaten_on >= from && m.eaten_on <= date)
      .toArray();
  }, [date], [] as Meal[]);

  const [targets, setTargets] = useState({ kcal: 2500, protein_g: 180, carbs_g: 280, fat_g: 70, derived: true });
  useEffect(() => {
    void resolveTargets(profile).then(setTargets);
  }, [profile]);

  const totals = useMemo(() => sumMeals(meals ?? []), [meals]);
  const weekAvg = useMemo(() => {
    const days = new Set((weekMeals ?? []).map((m) => m.eaten_on)).size || 1;
    const t = sumMeals(weekMeals ?? []);
    return {
      kcal: Math.round(t.kcal / days),
      protein_g: Math.round(t.protein_g / days),
    };
  }, [weekMeals]);

  return (
    <div className="page">
      <PageHeader
        title="Nutrition"
        subtitle={date === todayISO() ? "Today" : format(parseISO(date), "EEE d MMM")}
        action={
          <Button size="icon-sm" variant="secondary" onClick={() => setAddOpen(true)} aria-label="Log food">
            <Plus />
          </Button>
        }
      />

      <Card className="mb-3">
        <CardContent className="pt-4">
          <MacroRings
            kcal={totals.kcal}
            kcalTarget={targets.kcal}
            protein={totals.protein_g}
            proteinTarget={targets.protein_g}
            carbs={totals.carbs_g}
            carbsTarget={targets.carbs_g}
            fat={totals.fat_g}
            fatTarget={targets.fat_g}
          />
          {targets.derived && (
            <p className="mt-3 text-[11px] text-muted-foreground">
              Targets derived from your stats and goal. Override them in Me → Targets.
            </p>
          )}
        </CardContent>
      </Card>

      <div className="mb-3 grid grid-cols-2 gap-2">
        <Stat
          label="Remaining"
          value={Math.max(0, targets.kcal - totals.kcal)}
          unit="kcal"
          tone={totals.kcal > targets.kcal ? "muted" : "primary"}
          sub={totals.kcal > targets.kcal ? `${totals.kcal - targets.kcal} over` : "under target"}
        />
        <Stat label="7-day avg" value={weekAvg.kcal} unit="kcal" sub={`${weekAvg.protein_g} g protein/day`} />
      </div>

      {/* Favourites */}
      {!!favourites?.length && (
        <section className="mb-4">
          <h2 className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            One-tap favourites
          </h2>
          <div className="hide-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
            {favourites.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => void repeatMeal(f.id, defaultSlot())}
                className="min-w-[8.5rem] shrink-0 rounded-lg border border-border bg-card p-3 text-left active:bg-secondary/50"
              >
                <p className="truncate text-sm font-semibold">{f.name}</p>
                <p className="num text-[11px] text-muted-foreground">
                  {f.kcal} kcal · {f.protein_g}P
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Day list */}
      {SLOTS.map((s) => {
        const items = (meals ?? []).filter((m) => m.slot === s);
        if (!items.length) return null;
        return (
          <section key={s} className="mb-3">
            <h2 className="mb-1 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              {s}
            </h2>
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {items.map((m) => (
                <li key={m.id} className="flex items-center gap-2 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{m.name}</p>
                    <p className="num text-[11px] text-muted-foreground">
                      {m.kcal} kcal · {m.protein_g}P {m.carbs_g}C {m.fat_g}F
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void favouriteMeal(m.id, !m.is_favourite_template)}
                    aria-label="Save as favourite"
                    className="rounded-md p-2 text-muted-foreground"
                  >
                    <Heart className={m.is_favourite_template ? "size-4 fill-primary text-primary" : "size-4"} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteMeal(m.id)}
                    aria-label="Delete"
                    className="rounded-md p-2 text-muted-foreground"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      {meals && meals.length === 0 && (
        <Empty
          title="Nothing logged yet"
          body="Scan a barcode, search a product, or type the macros straight in."
          action={<Button onClick={() => setAddOpen(true)}>Log food</Button>}
        />
      )}

      <div className="mt-4 flex gap-2">
        <Button
          variant="ghost"
          className="flex-1"
          onClick={() => setDate((d) => format(subDays(parseISO(d), 1), "yyyy-MM-dd"))}
        >
          ← Previous day
        </Button>
        {date !== todayISO() && (
          <Button variant="ghost" className="flex-1" onClick={() => setDate(todayISO())}>
            Today
          </Button>
        )}
      </div>

      <AddFoodDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        slot={slot}
        onSlotChange={setSlot}
        date={date}
      />
    </div>
  );
}

function defaultSlot(): MealSlot {
  const h = new Date().getHours();
  if (h < 11) return "breakfast";
  if (h < 15) return "lunch";
  if (h < 21) return "dinner";
  return "snack";
}

/* ------------------------------------------------------------------ */

function AddFoodDialog({
  open,
  onOpenChange,
  slot,
  onSlotChange,
  date,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  slot: MealSlot;
  onSlotChange: (s: MealSlot) => void;
  date: string;
}) {
  const { user } = useSession();
  const [tab, setTab] = useState<"search" | "manual">("search");
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Food[]>([]);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<Food | null>(null);
  const [grams, setGrams] = useState("100");

  // Manual entry
  const [manual, setManual] = useState({ name: "", kcal: "", p: "", c: "", f: "" });

  const localFoods = useLiveQuery(() => db.foods.limit(50).toArray(), [], [] as Food[]);

  const runSearch = async () => {
    if (q.trim().length < 2) return;
    setBusy(true);
    try {
      // A pure number is almost certainly a barcode typed in by hand.
      if (/^\d{8,14}$/.test(q.trim())) {
        const f = await lookupBarcode(q.trim());
        setResults(f ? [f] : []);
      } else {
        setResults(await searchFoods(q));
      }
    } catch {
      // Offline: fall back to the local catalogue of things logged before.
      const needle = q.toLowerCase();
      setResults((localFoods ?? []).filter((f) => f.name.toLowerCase().includes(needle)));
    } finally {
      setBusy(false);
    }
  };

  const confirmPicked = async () => {
    if (!user || !picked) return;
    await quickLogFood(user.id, picked, parseFloat(grams) || 100, slot);
    setPicked(null);
    setQ("");
    setResults([]);
    onOpenChange(false);
  };

  const saveManual = async () => {
    if (!user || !manual.name) return;
    await logMeal({
      userId: user.id,
      slot,
      name: manual.name,
      eatenOn: date,
      items: [
        {
          food_id: null,
          name: manual.name,
          grams: 0,
          kcal: Number(manual.kcal) || 0,
          protein_g: Number(manual.p) || 0,
          carbs_g: Number(manual.c) || 0,
          fat_g: Number(manual.f) || 0,
        },
      ],
    });
    setManual({ name: "", kcal: "", p: "", c: "", f: "" });
    onOpenChange(false);
  };

  const preview = picked ? macrosFor(picked, parseFloat(grams) || 0) : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="h-[88dvh]">
        <DialogHeader>
          <DialogTitle>Log food</DialogTitle>
        </DialogHeader>

        <Select value={slot} onValueChange={(v) => onSlotChange(v as MealSlot)}>
          <SelectTrigger className="mb-2 capitalize">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SLOTS.map((s) => (
              <SelectItem key={s} value={s} className="capitalize">
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="mb-2 flex gap-1 rounded-lg bg-secondary/60 p-1">
          {(["search", "manual"] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`flex-1 rounded-md py-1.5 text-sm font-medium capitalize ${
                tab === t ? "bg-background" : "text-muted-foreground"
              }`}
            >
              {t === "search" ? "Search / barcode" : "Manual"}
            </button>
          ))}
        </div>

        {tab === "search" ? (
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runSearch();
              }}
              className="relative mb-2"
            >
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Product name or barcode digits"
                enterKeyHint="search"
                className="pl-9 pr-12"
              />
              <button
                type="submit"
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-2 text-muted-foreground"
                aria-label="Search"
              >
                {busy ? <Loader2 className="size-4 animate-spin" /> : <Barcode className="size-4" />}
              </button>
            </form>

            <div className="-mx-1 flex-1 overflow-y-auto px-1">
              {results.length === 0 && !busy && (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  Open Food Facts covers most South African supermarket products. Type a name or the
                  barcode digits.
                </p>
              )}
              <ul className="divide-y divide-border">
                {results.map((f) => (
                  <li key={f.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setPicked(f);
                        setGrams(String(f.serving_size_g || 100));
                      }}
                      className="w-full py-3 text-left"
                    >
                      <p className="truncate text-sm font-medium">{f.name}</p>
                      <p className="num truncate text-[11px] text-muted-foreground">
                        {f.brand ? `${f.brand} · ` : ""}
                        {f.kcal_per_100g} kcal · {f.protein_per_100g}P {f.carbs_per_100g}C{" "}
                        {f.fat_per_100g}F per 100 g
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : (
          <div className="flex-1 space-y-3 overflow-y-auto">
            <div className="space-y-1.5">
              <Label htmlFor="mn">What was it</Label>
              <Input
                id="mn"
                value={manual.name}
                onChange={(e) => setManual((m) => ({ ...m, name: e.target.value }))}
                placeholder="Chicken, rice and veg"
              />
            </div>
            <div className="grid grid-cols-4 gap-2">
              {([
                ["kcal", "kcal"],
                ["p", "Protein"],
                ["c", "Carbs"],
                ["f", "Fat"],
              ] as const).map(([key, label]) => (
                <div key={key} className="space-y-1.5">
                  <Label htmlFor={`m-${key}`}>{label}</Label>
                  <Input
                    id={`m-${key}`}
                    inputMode="numeric"
                    value={manual[key]}
                    onChange={(e) =>
                      setManual((m) => ({ ...m, [key]: e.target.value.replace(/[^\d.]/g, "") }))
                    }
                    className="num text-center"
                  />
                </div>
              ))}
            </div>
            <Button size="lg" className="w-full" onClick={saveManual} disabled={!manual.name}>
              Log it
            </Button>
          </div>
        )}

        {/* Portion sheet */}
        <Dialog open={!!picked} onOpenChange={(v) => !v && setPicked(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="truncate">{picked?.name}</DialogTitle>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="grams">Amount (g)</Label>
              <Input
                id="grams"
                inputMode="decimal"
                autoFocus
                value={grams}
                onChange={(e) => setGrams(e.target.value.replace(/[^\d.]/g, ""))}
                className="num text-center text-2xl font-bold"
              />
              {picked?.serving_label && (
                <Badge variant="secondary">Serving: {picked.serving_label}</Badge>
              )}
            </div>
            {preview && (
              <p className="num mt-3 text-center text-sm text-muted-foreground">
                {preview.kcal} kcal · {preview.protein_g}P {preview.carbs_g}C {preview.fat_g}F
              </p>
            )}
            <Button size="lg" className="mt-3 w-full" onClick={confirmPicked}>
              Add to {slot}
            </Button>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}
