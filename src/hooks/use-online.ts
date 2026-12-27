"use client";

import { useEffect, useState } from "react";
import { onSyncChange, syncNow, type SyncState } from "@/lib/sync";

export function useOnline() {
  const [online, setOnline] = useState(true);

  useEffect(() => {
    setOnline(navigator.onLine);
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => {
      window.removeEventListener("online", up);
      window.removeEventListener("offline", down);
    };
  }, []);

  return online;
}

export function useSyncStatus() {
  const [state, setState] = useState<SyncState>("idle");
  const [pending, setPending] = useState(0);

  useEffect(() => {
    const off = onSyncChange((s, p) => {
      setState(s);
      setPending(p);
    });
    return () => {
      off();
    };
  }, []);

  return { state, pending, sync: syncNow };
}
