"use client";

import { useEffect, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { photoUrl } from "@/lib/sync";
import type { ProgressPhoto } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Before/after with a draggable divider. Pointer events so it works with a
 * thumb, a mouse, or a stylus without three code paths.
 */
export function PhotoCompare({
  before,
  after,
  className,
}: {
  before: ProgressPhoto | null;
  after: ProgressPhoto | null;
  className?: string;
}) {
  const [pct, setPct] = useState(50);
  const [urls, setUrls] = useState<{ before?: string | null; after?: string | null }>({});
  const frameRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [b, a] = await Promise.all([
        before ? photoUrl(before.storage_path) : Promise.resolve(null),
        after ? photoUrl(after.storage_path) : Promise.resolve(null),
      ]);
      if (!cancelled) setUrls({ before: b, after: a });
    })();
    return () => {
      cancelled = true;
    };
  }, [before?.storage_path, after?.storage_path, before, after]);

  const move = (clientX: number) => {
    const el = frameRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPct(Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100)));
  };

  if (!before || !after) {
    return (
      <div className={cn("flex aspect-[3/4] items-center justify-center rounded-lg border border-dashed border-border text-sm text-muted-foreground", className)}>
        Pick two dates to compare
      </div>
    );
  }

  return (
    <div className={className}>
      <div
        ref={frameRef}
        className="relative aspect-[3/4] w-full touch-none select-none overflow-hidden rounded-lg bg-secondary"
        onPointerDown={(e) => {
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          move(e.clientX);
        }}
        onPointerMove={(e) => dragging.current && move(e.clientX)}
        onPointerUp={() => (dragging.current = false)}
        onPointerCancel={() => (dragging.current = false)}
      >
        {/* after (full) */}
        {urls.after && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={urls.after} alt={`Progress photo ${after.taken_on}`} className="absolute inset-0 size-full object-cover" />
        )}
        {/* before (clipped) */}
        {urls.before && (
          <div className="absolute inset-0 overflow-hidden" style={{ width: `${pct}%` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={urls.before}
              alt={`Progress photo ${before.taken_on}`}
              className="absolute inset-0 h-full object-cover"
              style={{ width: frameRef.current?.clientWidth ?? "100%", maxWidth: "none" }}
            />
          </div>
        )}

        {/* divider */}
        <div
          className="pointer-events-none absolute inset-y-0 w-0.5 bg-primary"
          style={{ left: `${pct}%` }}
        >
          <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-primary bg-background px-2 py-3 text-[10px] font-bold text-primary">
            ↔
          </div>
        </div>

        <span className="absolute bottom-2 left-2 rounded bg-black/70 px-2 py-1 text-[11px] font-medium">
          {format(parseISO(before.taken_on), "d MMM yy")}
        </span>
        <span className="absolute bottom-2 right-2 rounded bg-black/70 px-2 py-1 text-[11px] font-medium">
          {format(parseISO(after.taken_on), "d MMM yy")}
        </span>
      </div>

      <input
        type="range"
        min={0}
        max={100}
        value={pct}
        onChange={(e) => setPct(Number(e.target.value))}
        aria-label="Comparison position"
        className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-secondary accent-[hsl(var(--primary))]"
      />
    </div>
  );
}
