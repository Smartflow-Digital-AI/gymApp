"use client";

import { useState } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, ChevronRight, Download, ListPlus, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty } from "@/components/empty";
import { useSession } from "@/hooks/use-session";
import { createRoutine, deleteRoutine, installProgram, programTemplates } from "@/lib/routines";
import type { Routine } from "@/lib/types";

const DAY_LABEL = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export default function RoutinesPage() {
  const { user } = useSession();
  const [installing, setInstalling] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [name, setName] = useState("");

  const routines = useLiveQuery(
    () => db.routines.filter((r) => !r.deleted_at).sortBy("order_index"),
    [],
    [] as Routine[],
  );

  const install = async (key: string) => {
    if (!user) return;
    const program = programTemplates().find((p) => p.key === key);
    if (!program) return;
    setInstalling(key);
    try {
      await installProgram(program, user.id);
    } finally {
      setInstalling(null);
    }
  };

  return (
    <div className="page">
      <PageHeader title="Routines" subtitle="Templates and your own splits" back="/workout" />

      <Tabs defaultValue="mine">
        <TabsList>
          <TabsTrigger value="mine">Mine</TabsTrigger>
          <TabsTrigger value="templates">Templates</TabsTrigger>
        </TabsList>

        <TabsContent value="mine" className="space-y-2">
          {!routines?.length && (
            <Empty
              icon={ListPlus}
              title="No routines"
              body="Install a template, or build one from scratch."
            />
          )}
          {routines?.map((r) => (
            <Card key={r.id}>
              <CardContent className="flex items-center gap-2 pt-4">
                <Link href={`/routines/${r.id}`} className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{r.name}</p>
                  {!!r.days_of_week.length && (
                    <p className="text-[11px] text-muted-foreground">
                      {r.days_of_week.map((d) => DAY_LABEL[d]).join(" · ")}
                    </p>
                  )}
                </Link>
                <button
                  type="button"
                  onClick={async () => {
                    if (confirm(`Delete "${r.name}"?`)) await deleteRoutine(r.id);
                  }}
                  aria-label="Delete routine"
                  className="rounded-md p-2 text-muted-foreground"
                >
                  <Trash2 className="size-4" />
                </button>
                <ChevronRight className="size-4 text-muted-foreground" />
              </CardContent>
            </Card>
          ))}

          <Button variant="outline" size="lg" className="w-full" onClick={() => setNewOpen(true)}>
            <ListPlus /> New routine
          </Button>
        </TabsContent>

        <TabsContent value="templates" className="space-y-3">
          {programTemplates().map((p) => (
            <Card key={p.key}>
              <CardContent className="pt-4">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{p.name}</p>
                    <Badge variant="secondary" className="mt-1">
                      {p.daysPerWeek} days / week
                    </Badge>
                  </div>
                </div>
                <p className="mt-2 text-sm text-muted-foreground">{p.blurb}</p>
                <ul className="mt-2 space-y-0.5">
                  {p.routines.map((r) => (
                    <li key={r.key} className="truncate text-[11px] text-muted-foreground">
                      · {r.name} — {r.exercises.length} exercises
                    </li>
                  ))}
                </ul>
                <Button
                  variant="secondary"
                  className="mt-3 w-full"
                  disabled={installing === p.key}
                  onClick={() => void install(p.key)}
                >
                  {installing === p.key ? <Check /> : <Download />} Install
                </Button>
              </CardContent>
            </Card>
          ))}
        </TabsContent>
      </Tabs>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New routine</DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Push A"
          />
          <Button
            size="lg"
            className="mt-3 w-full"
            disabled={!name.trim() || !user}
            onClick={async () => {
              if (!user) return;
              await createRoutine(user.id, name.trim());
              setName("");
              setNewOpen(false);
            }}
          >
            Create
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
