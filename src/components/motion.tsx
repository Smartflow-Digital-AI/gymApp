"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Small motion primitives. No animation library — these are a few lines each
 * and everything heavy runs on the compositor.
 */

/** Counts up to `value` on mount and whenever it changes. */
export function AnimatedNumber({
  value,
  decimals = 0,
  duration = 650,
  className,
  format,
}: {
  value: number;
  decimals?: number;
  duration?: number;
  className?: string;
  format?: (n: number) => string;
}) {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const from = fromRef.current;
    const delta = value - from;
    if (reduce || delta === 0) {
      setShown(value);
      fromRef.current = value;
      return;
    }

    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // easeOutExpo — fast off the line, settles softly
      const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      setShown(from + delta * eased);
      if (t < 1) rafRef.current = requestAnimationFrame(tick);
      else fromRef.current = value;
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      fromRef.current = value;
    };
  }, [value, duration]);

  const rounded = Number(shown.toFixed(decimals));
  return <span className={cn("num tabular-nums", className)}>{format ? format(rounded) : rounded.toLocaleString()}</span>;
}

/**
 * Circular progress. Used for the rest timer and the weekly target.
 * The ring is drawn from the top and sweeps clockwise.
 */
export function ProgressRing({
  progress,
  size = 160,
  stroke = 10,
  trackClassName,
  ringClassName,
  children,
  className,
}: {
  /** 0..1 */
  progress: number;
  size?: number;
  stroke?: number;
  trackClassName?: string;
  ringClassName?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, progress));

  return (
    <div className={cn("relative grid place-items-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className={cn("stroke-secondary", trackClassName)}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped)}
          className={cn("stroke-primary transition-[stroke-dashoffset] duration-500 ease-out", ringClassName)}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center">{children}</div>
    </div>
  );
}

/** A one-shot ring that expands and fades. Fired when a set is logged. */
export function Burst({ trigger }: { trigger: number }) {
  if (!trigger) return null;
  return (
    <span
      key={trigger}
      aria-hidden
      className="pointer-events-none absolute inset-0 rounded-md border-2 border-primary"
      style={{ animation: "burst 0.5s ease-out forwards" }}
    />
  );
}

/** Horizontal shine that sweeps across a surface once. */
export function Sheen({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("pointer-events-none absolute inset-y-0 w-1/3 skew-x-12 bg-white/[0.07] blur-md", className)}
      style={{ animation: "sweep 2.6s ease-in-out 0.6s infinite" }}
    />
  );
}
