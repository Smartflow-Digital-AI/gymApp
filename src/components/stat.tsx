import { cn } from "@/lib/utils";

/**
 * The core readout. Label small and quiet, number loud — readable at
 * arm's length, mid-set, in a dark room.
 */
export function Stat({
  label,
  value,
  unit,
  sub,
  tone = "default",
  className,
}: {
  label: string;
  value: string | number;
  unit?: string;
  sub?: string;
  tone?: "default" | "primary" | "muted";
  className?: string;
}) {
  return (
    <div className={cn("rounded-lg border border-border bg-card p-3", className)}>
      <div className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
        {label}
      </div>
      <div className="mt-1 flex items-baseline gap-1">
        <span
          className={cn(
            "num text-[1.75rem] font-bold leading-none tracking-tight",
            tone === "primary" && "text-primary",
            tone === "muted" && "text-muted-foreground",
          )}
        >
          {value}
        </span>
        {unit && <span className="text-xs font-medium text-muted-foreground">{unit}</span>}
      </div>
      {sub && <div className="mt-1 truncate text-[11px] text-muted-foreground">{sub}</div>}
    </div>
  );
}
