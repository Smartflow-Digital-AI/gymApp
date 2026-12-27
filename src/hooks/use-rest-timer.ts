"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { buzz } from "@/lib/utils";

/**
 * Rest timer. Counts from a wall-clock end time rather than ticking a counter,
 * so it stays accurate when the phone screen sleeps mid-set.
 */
export function useRestTimer() {
  const [endAt, setEndAt] = useState<number | null>(null);
  const [duration, setDuration] = useState(120);
  const [remaining, setRemaining] = useState(0);
  const firedRef = useRef(false);

  useEffect(() => {
    if (endAt == null) return;
    firedRef.current = false;

    const tick = () => {
      const left = Math.max(0, (endAt - Date.now()) / 1000);
      setRemaining(left);
      if (left <= 0 && !firedRef.current) {
        firedRef.current = true;
        buzz([120, 80, 120]);
        notify();
      }
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [endAt]);

  const start = useCallback((seconds: number) => {
    setDuration(seconds);
    setEndAt(Date.now() + seconds * 1000);
  }, []);

  const adjust = useCallback(
    (delta: number) => {
      setEndAt((prev) => (prev == null ? null : Math.max(Date.now(), prev + delta * 1000)));
      setDuration((d) => Math.max(5, d + delta));
    },
    [],
  );

  const stop = useCallback(() => {
    setEndAt(null);
    setRemaining(0);
  }, []);

  return {
    running: endAt != null && remaining > 0,
    finished: endAt != null && remaining <= 0,
    remaining,
    duration,
    start,
    stop,
    adjust,
  };
}

function notify() {
  if (typeof Notification === "undefined") return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification("Rest over", { body: "Next set.", tag: "rest-timer", silent: false });
  } catch {
    /* Safari PWAs need a service-worker registration; the vibration still fires. */
  }
}
