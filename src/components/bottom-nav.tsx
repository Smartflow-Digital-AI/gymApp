"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Dumbbell, History, LineChart, Apple, User } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Thumb-zone navigation. Five destinations, no nesting, no hamburger.
 * Everything else in the app is reachable in one more tap from one of these.
 */
const TABS = [
  { href: "/workout", label: "Workout", icon: Dumbbell },
  { href: "/history", label: "History", icon: History },
  { href: "/progress", label: "Progress", icon: LineChart },
  { href: "/nutrition", label: "Nutrition", icon: Apple },
  { href: "/me", label: "Me", icon: User },
] as const;

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/85 backdrop-blur-xl"
      aria-label="Primary"
    >
      <ul className="mx-auto flex max-w-lg items-stretch safe-bottom">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-[3.75rem] flex-col items-center justify-center gap-1 text-[10px] font-medium uppercase tracking-wide transition-colors",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className={cn("size-6", active && "drop-shadow-[0_0_8px_hsl(var(--primary)/0.5)]")} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
