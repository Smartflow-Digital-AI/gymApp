import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { SyncBadge } from "./sync-badge";

export function PageHeader({
  title,
  subtitle,
  back,
  action,
}: {
  title: string;
  subtitle?: string;
  back?: string;
  action?: React.ReactNode;
}) {
  return (
    <header className="safe-top sticky top-0 z-30 -mx-4 mb-4 border-b border-border bg-background/85 px-4 pb-3 pt-3 backdrop-blur-xl">
      <div className="flex items-start gap-2">
        {back && (
          <Link
            href={back}
            className="-ml-2 mt-0.5 rounded-md p-2 text-muted-foreground hover:bg-secondary"
            aria-label="Back"
          >
            <ChevronLeft className="size-5" />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="truncate text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {action ?? <SyncBadge className="mt-2" />}
      </div>
    </header>
  );
}
