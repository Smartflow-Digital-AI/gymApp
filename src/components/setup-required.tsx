"use client";

import { AlertTriangle, Terminal } from "lucide-react";

/**
 * Shown when NEXT_PUBLIC_SUPABASE_URL / _ANON_KEY are missing. This is the
 * expected state on a fresh clone, so it gets a real screen rather than a stack
 * trace — including the bit people miss, which is that Next inlines these at
 * startup and the dev server has to be restarted.
 */
export function SetupRequired() {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-6 py-10">
      <AlertTriangle className="mb-4 size-8 text-warn" />
      <h1 className="text-2xl font-bold tracking-tight">Supabase isn&apos;t configured</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        The app needs your project URL and anon key before it can sign you in.
      </p>

      <ol className="mt-6 space-y-4 text-sm">
        <li>
          <p className="font-semibold">1. Create the env file</p>
          <pre className="mt-1.5 overflow-x-auto rounded-lg bg-secondary/60 p-3 text-[12px] leading-relaxed">
            <code>copy .env.example .env.local</code>
          </pre>
        </li>
        <li>
          <p className="font-semibold">2. Fill in both values</p>
          <p className="text-muted-foreground">
            Supabase dashboard → your project → Project Settings → API. You want the{" "}
            <em>Project URL</em> and the <em>anon / public</em> key — not the service role key.
          </p>
        </li>
        <li>
          <p className="font-semibold">3. Run the schema</p>
          <p className="text-muted-foreground">
            Paste <code className="rounded bg-secondary/60 px-1">supabase/schema.sql</code> into the
            SQL Editor and run it, if you haven&apos;t already.
          </p>
        </li>
        <li>
          <p className="font-semibold">4. Restart the dev server</p>
          <p className="text-muted-foreground">
            This is the step people miss. Next.js inlines{" "}
            <code className="rounded bg-secondary/60 px-1">NEXT_PUBLIC_*</code> variables when the
            server starts, so editing the file while it&apos;s running changes nothing.
          </p>
          <pre className="mt-1.5 flex items-center gap-2 overflow-x-auto rounded-lg bg-secondary/60 p-3 text-[12px]">
            <Terminal className="size-3.5 shrink-0 text-muted-foreground" />
            <code>Ctrl+C, then npm run dev</code>
          </pre>
        </li>
      </ol>

      <p className="mt-6 text-[11px] text-muted-foreground">
        Full walkthrough is in README.md → Setup.
      </p>
    </div>
  );
}
