"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";

/**
 * Post-signup landing. Deliberately thin — the app is usable immediately and
 * settings live in Me, so there's no six-step onboarding wizard to sit through.
 */
export default function SetupPage() {
  const router = useRouter();
  return (
    <div className="page">
      <PageHeader title="You're in" subtitle="Two things worth doing now" />
      <ol className="mb-6 space-y-3 text-sm">
        <li>
          <span className="font-semibold">1. Set a PIN or turn on biometrics</span>
          <p className="text-muted-foreground">So you never type that password again.</p>
        </li>
        <li>
          <span className="font-semibold">2. Install a routine</span>
          <p className="text-muted-foreground">PPL, Upper/Lower, 5/3/1 — all pre-built.</p>
        </li>
      </ol>
      <Button size="lg" className="w-full" onClick={() => router.replace("/me")}>
        Open settings
      </Button>
      <Button variant="ghost" className="mt-2 w-full" onClick={() => router.replace("/")}>
        Skip for now
      </Button>
    </div>
  );
}
