"use client";

import { useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { format, parseISO } from "date-fns";
import { Camera, Images, Loader2, Trash2 } from "lucide-react";
import { db } from "@/lib/db";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Empty } from "@/components/empty";
import { PhotoCompare } from "@/components/photo-compare";
import { PhotoThumb } from "@/components/photo-thumb";
import { useSession } from "@/hooks/use-session";
import { useProfile } from "@/hooks/use-profile";
import { deletePhoto, nextPhotoDue, POSES, savePhoto } from "@/lib/photos";
import { prettyBytes } from "@/lib/images";
import type { PhotoPose, ProgressPhoto } from "@/lib/types";
import { todayISO } from "@/lib/utils";

export default function PhotosPage() {
  const { user } = useSession();
  const profile = useProfile();
  const [busy, setBusy] = useState<PhotoPose | null>(null);
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});

  const photos = useLiveQuery(
    () => db.progress_photos.filter((p) => !p.deleted_at).toArray(),
    [],
    [] as ProgressPhoto[],
  );

  const due = useLiveQuery(
    () => nextPhotoDue(profile?.photo_reminder_days ?? 14),
    [profile?.photo_reminder_days],
  );

  const dates = Array.from(new Set((photos ?? []).map((p) => p.taken_on))).sort().reverse();
  const todays = (photos ?? []).filter((p) => p.taken_on === todayISO());

  const capture = async (pose: PhotoPose, file: File) => {
    if (!user) return;
    setBusy(pose);
    try {
      await savePhoto(user.id, file, pose);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="page">
      <PageHeader title="Photos" subtitle="Front · side · back, every two weeks" back="/progress" />

      {due && due.overdueDays > 0 && (
        <Badge className="mb-3 w-full justify-center py-2">
          Photos are {due.overdueDays} day{due.overdueDays === 1 ? "" : "s"} overdue
        </Badge>
      )}

      <Tabs defaultValue="capture">
        <TabsList>
          <TabsTrigger value="capture">Capture</TabsTrigger>
          <TabsTrigger value="compare">Compare</TabsTrigger>
          <TabsTrigger value="timeline">Timeline</TabsTrigger>
        </TabsList>

        {/* ------------- Capture ------------- */}
        <TabsContent value="capture">
          <div className="grid grid-cols-3 gap-2">
            {POSES.map((pose) => {
              const existing = todays.find((p) => p.pose === pose);
              return (
                <div key={pose}>
                  <input
                    ref={(el) => {
                      inputs.current[pose] = el;
                    }}
                    type="file"
                    accept="image/*"
                    capture="user"
                    hidden
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void capture(pose, file);
                      e.target.value = "";
                    }}
                  />
                  {existing ? (
                    <PhotoThumb photo={existing} onClick={() => inputs.current[pose]?.click()} />
                  ) : (
                    <button
                      type="button"
                      onClick={() => inputs.current[pose]?.click()}
                      className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 rounded-md border border-dashed border-border text-muted-foreground active:bg-secondary/50"
                    >
                      {busy === pose ? (
                        <Loader2 className="size-6 animate-spin" />
                      ) : (
                        <Camera className="size-6" />
                      )}
                      <span className="text-xs font-medium capitalize">{pose}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
            Shot in the same spot, same light, same time of day, and they&apos;re actually comparable.
            Each one is compressed to WebP at 1080px before it leaves the phone — about{" "}
            {prettyBytes(200 * 1024)} each — and uploads when you&apos;re back on signal.
          </p>

          {!!todays.length && (
            <div className="mt-4 space-y-1">
              {todays.map((p) => (
                <div key={p.id} className="flex items-center gap-2 text-sm">
                  <span className="flex-1 capitalize">{p.pose}</span>
                  <span className="num text-xs text-muted-foreground">
                    {p.width}×{p.height} · {prettyBytes(p.bytes)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void deletePhoto(p.id)}
                    aria-label={`Delete ${p.pose} photo`}
                    className="rounded-md p-1.5 text-muted-foreground"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ------------- Compare ------------- */}
        <TabsContent value="compare">
          <CompareTab photos={photos ?? []} dates={dates} />
        </TabsContent>

        {/* ------------- Timeline ------------- */}
        <TabsContent value="timeline">
          {dates.length === 0 && (
            <Empty icon={Images} title="No photos yet" body="Take your first set on the Capture tab." />
          )}
          {dates.map((d) => (
            <section key={d} className="mb-4">
              <h2 className="mb-1.5 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                {format(parseISO(d), "d MMMM yyyy")}
              </h2>
              <div className="grid grid-cols-3 gap-2">
                {(photos ?? [])
                  .filter((p) => p.taken_on === d)
                  .sort((a, b) => POSES.indexOf(a.pose) - POSES.indexOf(b.pose))
                  .map((p) => (
                    <PhotoThumb key={p.id} photo={p} />
                  ))}
              </div>
            </section>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function CompareTab({ photos, dates }: { photos: ProgressPhoto[]; dates: string[] }) {
  const [pose, setPose] = useState<PhotoPose>("front");
  const [beforeDate, setBeforeDate] = useState(dates[dates.length - 1] ?? "");
  const [afterDate, setAfterDate] = useState(dates[0] ?? "");

  if (dates.length < 2) {
    return (
      <Empty
        icon={Images}
        title="Need two sessions"
        body="Once you have photos from two different dates you can slide between them."
      />
    );
  }

  const find = (date: string) => photos.find((p) => p.taken_on === date && p.pose === pose) ?? null;

  return (
    <div className="space-y-3">
      <div className="flex gap-1.5">
        {POSES.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPose(p)}
            className={`flex-1 rounded-md py-2 text-sm font-medium capitalize ${
              pose === p ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"
            }`}
          >
            {p}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="mb-1 block text-[10px] uppercase tracking-widest text-muted-foreground">
            Before
          </label>
          <Select value={beforeDate} onValueChange={setBeforeDate}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {dates.map((d) => (
                <SelectItem key={d} value={d}>
                  {format(parseISO(d), "d MMM yy")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="mb-1 block text-[10px] uppercase tracking-widest text-muted-foreground">
            After
          </label>
          <Select value={afterDate} onValueChange={setAfterDate}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {dates.map((d) => (
                <SelectItem key={d} value={d}>
                  {format(parseISO(d), "d MMM yy")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <PhotoCompare before={find(beforeDate)} after={find(afterDate)} />
    </div>
  );
}
