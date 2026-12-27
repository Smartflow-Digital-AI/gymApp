"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BottomNav } from "./bottom-nav";
import { SetupRequired } from "./setup-required";
import { useSession } from "@/hooks/use-session";
import { ensureProfile } from "@/hooks/use-profile";
import { isUnlocked, lockConfigured } from "@/lib/auth";
import { seedExerciseLibrary } from "@/lib/exercise-api";
import { startSyncLoop } from "@/lib/sync";
import { Dumbbell } from "lucide-react";

const PUBLIC_ROUTES = ["/login", "/lock"];

/**
 * Boots the app: config check -> session -> device lock -> first-run seed ->
 * sync loop. Everything below this renders against IndexedDB, never the network.
 */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, configured } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [booting, setBooting] = useState(true);
  const [status, setStatus] = useState("Starting…");

  const isPublic = PUBLIC_ROUTES.some((r) => pathname.startsWith(r));

  useEffect(() => {
    if (!configured || loading) return;

    (async () => {
      if (!user) {
        if (!isPublic) router.replace("/login");
        setBooting(false);
        return;
      }

      // A configured device lock gates the UI on every cold start.
      if (!isPublic && (await lockConfigured()) && !(await isUnlocked())) {
        router.replace("/lock");
        setBooting(false);
        return;
      }

      await ensureProfile(user.id);
      await seedExerciseLibrary(setStatus);
      setBooting(false);
    })();
  }, [user, loading, configured, isPublic, pathname, router]);

  useEffect(() => {
    if (!configured || !user) return;
    return startSyncLoop();
  }, [configured, user]);

  // No keys yet — expected on a fresh clone. Show the setup steps, not a crash.
  if (!configured) return <SetupRequired />;

  if (loading || (booting && !isPublic)) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-8">
        <Dumbbell className="size-10 animate-pulse text-primary" />
        <p className="text-sm text-muted-foreground">{status}</p>
      </div>
    );
  }

  return (
    <>
      <main className="min-h-dvh">{children}</main>
      {!isPublic && <BottomNav />}
    </>
  );
}
