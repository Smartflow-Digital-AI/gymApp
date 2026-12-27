"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import {
  ChevronRight,
  Dumbbell,
  Fingerprint,
  KeyRound,
  LogOut,
  RefreshCw,
  Target,
} from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useProfile, saveProfile } from "@/hooks/use-profile";
import { useSession } from "@/hooks/use-session";
import { useSyncStatus } from "@/hooks/use-online";
import {
  clearBiometric,
  clearPin,
  enrolBiometric,
  hasBiometric,
  hasPin,
  platformAuthenticatorAvailable,
  setPin,
  signOut,
} from "@/lib/auth";
import { resolveTargets } from "@/lib/nutrition";
import { ageFrom, macroTargets } from "@/lib/calc";
import type { ActivityLevel, Goal, Sex, WeightUnit } from "@/lib/types";

export default function MePage() {
  const router = useRouter();
  const { user } = useSession();
  const profile = useProfile();
  const { state, pending, sync } = useSyncStatus();

  const [pinOpen, setPinOpen] = useState(false);
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [bio, setBio] = useState(false);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [pinSet, setPinSet] = useState(false);

  const counts = useLiveQuery(async () => ({
    workouts: await db.workouts.filter((w) => !!w.finished_at && !w.deleted_at).count(),
    exercises: await db.exercises.count(),
    prs: await db.personal_records.count(),
  }), []);

  useEffect(() => {
    void (async () => {
      setBio(await hasBiometric());
      setPinSet(await hasPin());
      setBioAvailable(await platformAuthenticatorAvailable());
    })();
  }, []);

  if (!profile) return <div className="page pt-20 text-center text-muted-foreground">Loading…</div>;

  const set = (patch: Parameters<typeof saveProfile>[1]) => void saveProfile(profile, patch);

  return (
    <div className="page">
      <PageHeader title="Me" subtitle={user?.email ?? ""} />

      <div className="mb-4 grid grid-cols-3 gap-2 text-center">
        <Card><CardContent className="pt-4"><p className="num text-xl font-bold">{counts?.workouts ?? 0}</p><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Workouts</p></CardContent></Card>
        <Card><CardContent className="pt-4"><p className="num text-xl font-bold">{counts?.prs ?? 0}</p><p className="text-[10px] uppercase tracking-wide text-muted-foreground">PRs</p></CardContent></Card>
        <Card><CardContent className="pt-4"><p className="num text-xl font-bold">{counts?.exercises ?? 0}</p><p className="text-[10px] uppercase tracking-wide text-muted-foreground">Exercises</p></CardContent></Card>
      </div>

      {/* Stats */}
      <Section title="Your stats">
        <Field label="Name">
          <Input
            defaultValue={profile.display_name ?? ""}
            onBlur={(e) => set({ display_name: e.target.value || null })}
            placeholder="What should the app call you"
          />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Height (cm)">
            <Input
              inputMode="numeric"
              defaultValue={profile.height_cm ?? ""}
              onBlur={(e) => set({ height_cm: parseInt(e.target.value, 10) || null })}
              className="num"
            />
          </Field>
          <Field label="Born">
            <Input
              type="date"
              defaultValue={profile.birth_date ?? ""}
              onBlur={(e) => set({ birth_date: e.target.value || null })}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Sex">
            <Select value={profile.sex} onValueChange={(v) => set({ sex: v as Sex })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="male">Male</SelectItem>
                <SelectItem value="female">Female</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Units">
            <Select value={profile.weight_unit} onValueChange={(v) => set({ weight_unit: v as WeightUnit })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="kg">Kilograms</SelectItem>
                <SelectItem value="lb">Pounds</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Goal">
            <Select value={profile.goal} onValueChange={(v) => set({ goal: v as Goal })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="cut">Cut</SelectItem>
                <SelectItem value="maintain">Maintain</SelectItem>
                <SelectItem value="bulk">Bulk</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label="Activity">
            <Select
              value={profile.activity_level}
              onValueChange={(v) => set({ activity_level: v as ActivityLevel })}
            >
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="sedentary">Desk job</SelectItem>
                <SelectItem value="light">Lightly active</SelectItem>
                <SelectItem value="moderate">Moderate</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="very_active">Very active</SelectItem>
              </SelectContent>
            </Select>
          </Field>
        </div>
      </Section>

      {/* Training */}
      <Section title="Training">
        <Field label="Default rest (seconds)">
          <Input
            inputMode="numeric"
            defaultValue={profile.default_rest_seconds}
            onBlur={(e) => set({ default_rest_seconds: parseInt(e.target.value, 10) || 120 })}
            className="num"
          />
        </Field>
        <Field label="Photo reminder (days)">
          <Input
            inputMode="numeric"
            defaultValue={profile.photo_reminder_days}
            onBlur={(e) => set({ photo_reminder_days: parseInt(e.target.value, 10) || 14 })}
            className="num"
          />
        </Field>
        <Row href="/exercises" icon={Dumbbell} label="Exercise library" />
        <Row href="/routines" icon={Target} label="Routines" />
        <button
          type="button"
          onClick={() => setTargetsOpen(true)}
          className="flex w-full items-center gap-3 py-3 text-left"
        >
          <Target className="size-5 text-muted-foreground" />
          <span className="flex-1 text-sm font-medium">Macro targets</span>
          <Badge variant="secondary">
            {profile.target_kcal ? "Manual" : "Auto"}
          </Badge>
          <ChevronRight className="size-4 text-muted-foreground" />
        </button>
      </Section>

      {/* Security */}
      <Section title="Security">
        <div className="flex items-center gap-3 py-2">
          <KeyRound className="size-5 text-muted-foreground" />
          <span className="flex-1 text-sm font-medium">PIN unlock</span>
          {pinSet ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                await clearPin();
                setPinSet(false);
              }}
            >
              Remove
            </Button>
          ) : null}
          <Button variant="secondary" size="sm" onClick={() => setPinOpen(true)}>
            {pinSet ? "Change" : "Set up"}
          </Button>
        </div>

        <div className="flex items-center gap-3 py-2">
          <Fingerprint className="size-5 text-muted-foreground" />
          <div className="flex-1">
            <p className="text-sm font-medium">Biometric unlock</p>
            {!bioAvailable && (
              <p className="text-[11px] text-muted-foreground">
                Not available on this device or browser
              </p>
            )}
          </div>
          <Switch
            checked={bio}
            disabled={!bioAvailable || !user}
            onCheckedChange={async (on) => {
              if (on && user?.email) {
                const ok = await enrolBiometric(user.email);
                setBio(ok);
              } else {
                await clearBiometric();
                setBio(false);
              }
            }}
          />
        </div>
      </Section>

      {/* Sync */}
      <Section title="Sync">
        <div className="flex items-center gap-3 py-2">
          <RefreshCw className="size-5 text-muted-foreground" />
          <div className="flex-1">
            <p className="text-sm font-medium capitalize">{state}</p>
            <p className="text-[11px] text-muted-foreground">
              {pending ? `${pending} change${pending === 1 ? "" : "s"} waiting` : "Everything is up to date"}
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => void sync()}>
            Sync now
          </Button>
        </div>
      </Section>

      <Button
        variant="ghost"
        className="mt-4 w-full text-destructive"
        onClick={async () => {
          await signOut();
          router.replace("/login");
        }}
      >
        <LogOut /> Sign out
      </Button>

      <p className="mt-6 text-center text-[11px] text-muted-foreground">
        Your log lives on this device first. Signing out keeps the local copy —
        clearing site data is what deletes it.
      </p>

      <PinDialog
        open={pinOpen}
        onOpenChange={setPinOpen}
        onSaved={() => {
          setPinSet(true);
          setPinOpen(false);
        }}
      />
      <TargetsDialog open={targetsOpen} onOpenChange={setTargetsOpen} />
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-4">
      <h2 className="mb-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
        {title}
      </h2>
      <Card>
        <CardContent className="space-y-2 divide-y divide-border pt-3">{children}</CardContent>
      </Card>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5 pt-2 first:pt-0">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function Row({
  href,
  icon: Icon,
  label,
}: {
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
}) {
  return (
    <Link href={href} className="flex items-center gap-3 py-3">
      <Icon className="size-5 text-muted-foreground" />
      <span className="flex-1 text-sm font-medium">{label}</span>
      <ChevronRight className="size-4 text-muted-foreground" />
    </Link>
  );
}

function PinDialog({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSaved: () => void;
}) {
  const [pin, setPinValue] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Set unlock PIN</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="PIN (4–8 digits)">
            <Input
              inputMode="numeric"
              type="password"
              autoFocus
              value={pin}
              onChange={(e) => setPinValue(e.target.value.replace(/\D/g, "").slice(0, 8))}
              className="num text-center text-2xl tracking-[0.5em]"
            />
          </Field>
          <Field label="Confirm">
            <Input
              inputMode="numeric"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value.replace(/\D/g, "").slice(0, 8))}
              className="num text-center text-2xl tracking-[0.5em]"
            />
          </Field>
          {error && <p className="text-sm text-destructive">{error}</p>}
        </div>
        <Button
          size="lg"
          className="mt-3 w-full"
          disabled={pin.length < 4}
          onClick={async () => {
            if (pin !== confirm) return setError("PINs don't match");
            try {
              await setPin(pin);
              setPinValue("");
              setConfirm("");
              setError(null);
              onSaved();
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not save PIN");
            }
          }}
        >
          Save PIN
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function TargetsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const profile = useProfile();
  const [values, setValues] = useState({ kcal: "", p: "", c: "", f: "" });
  const [auto, setAuto] = useState(true);

  const latest = useLiveQuery(() => db.body_metrics.orderBy("measured_on").reverse().first(), []);

  useEffect(() => {
    if (!profile) return;
    setAuto(profile.target_kcal == null);
    void resolveTargets(profile).then((t) =>
      setValues({
        kcal: String(t.kcal),
        p: String(t.protein_g),
        c: String(t.carbs_g),
        f: String(t.fat_g),
      }),
    );
  }, [profile, open]);

  if (!profile) return null;

  const derived = macroTargets({
    sex: profile.sex,
    weightKg: latest?.weight_kg ?? 80,
    heightCm: profile.height_cm ?? 175,
    age: ageFrom(profile.birth_date),
    activity: profile.activity_level,
    goal: profile.goal,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Macro targets</DialogTitle>
        </DialogHeader>

        <div className="mb-3 flex items-center gap-3 rounded-lg bg-secondary/50 p-3">
          <div className="flex-1">
            <p className="text-sm font-medium">Calculate automatically</p>
            <p className="text-[11px] text-muted-foreground">
              Maintenance ≈ {derived.tdee} kcal · {profile.goal} → {derived.kcal} kcal
            </p>
          </div>
          <Switch
            checked={auto}
            onCheckedChange={(on) => {
              setAuto(on);
              if (on) {
                void saveProfile(profile, {
                  target_kcal: null,
                  target_protein_g: null,
                  target_carbs_g: null,
                  target_fat_g: null,
                });
              }
            }}
          />
        </div>

        {!auto && (
          <div className="grid grid-cols-4 gap-2">
            {([
              ["kcal", "kcal"],
              ["p", "Protein"],
              ["c", "Carbs"],
              ["f", "Fat"],
            ] as const).map(([key, label]) => (
              <div key={key} className="space-y-1.5">
                <Label>{label}</Label>
                <Input
                  inputMode="numeric"
                  value={values[key]}
                  onChange={(e) =>
                    setValues((v) => ({ ...v, [key]: e.target.value.replace(/\D/g, "") }))
                  }
                  className="num text-center"
                />
              </div>
            ))}
          </div>
        )}

        {!auto && (
          <Button
            size="lg"
            className="mt-3 w-full"
            onClick={async () => {
              await saveProfile(profile, {
                target_kcal: Number(values.kcal) || null,
                target_protein_g: Number(values.p) || null,
                target_carbs_g: Number(values.c) || null,
                target_fat_g: Number(values.f) || null,
              });
              onOpenChange(false);
            }}
          >
            Save targets
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
