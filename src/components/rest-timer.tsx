"use client";

import { Minus, Plus, X } from "lucide-react";
import { Button } from "./ui/button";
import { ProgressRing } from "./motion";
import { mmss, cn } from "@/lib/utils";

/**
 * Rest timer, docked above the nav. A draining ring instead of a thin bar —
 * you can read it from the rack without putting your glasses on, and the
 * "GO" state is loud on purpose.
 */
export function RestTimerBar({
  remaining,
  duration,
  finished,
  onAdjust,
  onStop,
}: {
  remaining: number;
  duration: number;
  finished: boolean;
  onAdjust: (delta: number) => void;
  onStop: () => void;
}) {
  const progress = duration > 0 ? Math.max(0, Math.min(1, remaining / duration)) : 0;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[3.75rem] z-40 mx-auto max-w-lg px-3 pb-2">
      <div
        className={cn(
          "pointer-events-auto surface grain flex items-center gap-3 p-3 transition-colors",
          finished && "glow-primary border-primary/60",
        )}
      >
        <Button
          variant="secondary"
          size="icon"
          onClick={() => onAdjust(-15)}
          aria-label="Take 15 seconds off the rest"
        >
          <Minus />
        </Button>

        <div className="flex flex-1 items-center justify-center gap-3">
          <ProgressRing
            progress={progress}
            size={62}
            stroke={5}
            ringClassName={cn(
              "transition-[stroke-dashoffset] duration-200 ease-linear",
              finished && "stroke-primary",
              progress < 0.2 && !finished && "stroke-warn",
            )}
          >
            <span
              className={cn(
                "num text-[15px] font-bold leading-none",
                finished && "text-primary",
              )}
            >
              {finished ? "GO" : mmss(remaining)}
            </span>
          </ProgressRing>

          <div className="min-w-0">
            <p className="eyebrow">{finished ? "Rest over" : "Resting"}</p>
            <p className="truncate text-sm font-semibold">
              {finished ? "Next set" : `of ${mmss(duration)}`}
            </p>
          </div>
        </div>

        <Button
          variant="secondary"
          size="icon"
          onClick={() => onAdjust(15)}
          aria-label="Add 15 seconds to the rest"
        >
          <Plus />
        </Button>
        <Button variant="ghost" size="icon" onClick={onStop} aria-label="Dismiss timer">
          <X />
        </Button>
      </div>
    </div>
  );
}
