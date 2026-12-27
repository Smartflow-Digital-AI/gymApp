"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Delete, Fingerprint, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { hasBiometric, hasPin, unlockWithBiometric, verifyPin, signOut } from "@/lib/auth";
import { buzz, cn } from "@/lib/utils";

/**
 * Daily unlock. Biometric is attempted automatically on mount; the PIN pad is
 * the fallback and sits in the bottom half of the screen where the thumb is.
 */
export default function LockPage() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [shake, setShake] = useState(false);
  const [bio, setBio] = useState(false);
  const [pinSet, setPinSet] = useState(true);

  useEffect(() => {
    (async () => {
      const [b, p] = await Promise.all([hasBiometric(), hasPin()]);
      setBio(b);
      setPinSet(p);
      if (b) {
        const ok = await unlockWithBiometric();
        if (ok) router.replace("/");
      }
    })();
  }, [router]);

  useEffect(() => {
    if (pin.length < 4) return;
    (async () => {
      if (await verifyPin(pin)) {
        buzz(20);
        router.replace("/");
      } else {
        buzz([60, 40, 60]);
        setShake(true);
        setTimeout(() => {
          setShake(false);
          setPin("");
        }, 400);
      }
    })();
  }, [pin, router]);

  const press = (d: string) => {
    buzz(8);
    setPin((p) => (p.length >= 8 ? p : p + d));
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-sm flex-col px-6 pb-8">
      <div className="flex flex-1 flex-col items-center justify-center gap-6">
        <Lock className="size-7 text-muted-foreground" />
        <div className={cn("flex gap-3", shake && "animate-[pr-pop_0.4s_ease]")}>
          {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
            <span
              key={i}
              className={cn(
                "size-3.5 rounded-full border-2 transition-colors",
                i < pin.length ? "border-primary bg-primary" : "border-border",
                shake && "border-destructive",
              )}
            />
          ))}
        </div>
        {!pinSet && !bio && (
          <p className="text-center text-sm text-muted-foreground">
            No device lock set up yet — set one in Me → Security.
          </p>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <PadKey key={d} onClick={() => press(d)}>
            {d}
          </PadKey>
        ))}
        <PadKey
          onClick={() => bio && void unlockWithBiometric().then((ok) => ok && router.replace("/"))}
          muted
        >
          {bio ? <Fingerprint className="size-7" /> : ""}
        </PadKey>
        <PadKey onClick={() => press("0")}>0</PadKey>
        <PadKey onClick={() => setPin((p) => p.slice(0, -1))} muted>
          <Delete className="size-6" />
        </PadKey>
      </div>

      <Button
        variant="ghost"
        className="mt-4 text-muted-foreground"
        onClick={async () => {
          await signOut();
          router.replace("/login");
        }}
      >
        Sign out instead
      </Button>
    </div>
  );
}

function PadKey({
  children,
  onClick,
  muted,
}: {
  children: React.ReactNode;
  onClick: () => void;
  muted?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "num flex h-[4.5rem] items-center justify-center rounded-2xl text-3xl font-semibold transition-transform active:scale-95",
        muted ? "text-muted-foreground" : "bg-secondary/70",
      )}
    >
      {children}
    </button>
  );
}
