"use client";

import { CloudOff, RefreshCw, Check, AlertTriangle } from "lucide-react";
import { useSyncStatus } from "@/hooks/use-online";
import { cn } from "@/lib/utils";

/**
 * Honest sync state. "Saved on device" is the important message — the gym
 * basement has no signal and the user needs to know nothing was lost.
 */
export function SyncBadge({ className }: { className?: string }) {
  const { state, pending, sync } = useSyncStatus();

  const map = {
    idle: { icon: Check, text: pending ? `${pending} to sync` : "Synced", tone: "text-muted-foreground" },
    syncing: { icon: RefreshCw, text: "Syncing…", tone: "text-primary" },
    offline: { icon: CloudOff, text: pending ? `${pending} saved on device` : "Offline", tone: "text-warn" },
    error: { icon: AlertTriangle, text: "Sync failed", tone: "text-destructive" },
  } as const;

  const { icon: Icon, text, tone } = map[state];

  return (
    <button
      type="button"
      onClick={() => void sync()}
      className={cn("flex items-center gap-1.5 text-[11px] font-medium", tone, className)}
    >
      <Icon className={cn("size-3.5", state === "syncing" && "animate-spin")} />
      {text}
    </button>
  );
}
