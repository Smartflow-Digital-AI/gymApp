"use client";

import { getKV, setKV, db } from "./db";
import { supabase } from "./supabase/client";

/**
 * Two layers:
 *  1. Supabase email + password — once, on first launch. The session is
 *     persisted and auto-refreshed, so it effectively never expires.
 *  2. A device lock — 4-digit PIN or platform biometric — for daily access,
 *     because nobody wants to type a password between sets.
 *
 * The device lock is purely local. It gates the UI, not the data: the
 * Supabase session is what authorises reads/writes. That's the right trade
 * for a single-user personal log on a phone you already unlock with a face.
 */

const PIN_HASH = "lock:pin_hash";
const PIN_SALT = "lock:pin_salt";
const WEBAUTHN_ID = "lock:webauthn_credential_id";
const UNLOCKED_UNTIL = "lock:unlocked_until";
const LOCK_AFTER_MS = 1000 * 60 * 60 * 8; // re-lock after 8h idle

/* ----------------------------- PIN ------------------------------- */

function b64(buf: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(buf)));
}

function fromB64(s: string): Uint8Array {
  return Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
}

async function derive(pin: string, salt: Uint8Array): Promise<string> {
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: salt as BufferSource, iterations: 150_000, hash: "SHA-256" },
    keyMaterial,
    256,
  );
  return b64(bits);
}

export async function setPin(pin: string): Promise<void> {
  if (!/^\d{4,8}$/.test(pin)) throw new Error("PIN must be 4–8 digits");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  await setKV(PIN_SALT, b64(salt.buffer));
  await setKV(PIN_HASH, await derive(pin, salt));
}

export async function hasPin(): Promise<boolean> {
  return (await getKV<string | null>(PIN_HASH, null)) !== null;
}

export async function verifyPin(pin: string): Promise<boolean> {
  const saltB64 = await getKV<string | null>(PIN_SALT, null);
  const hash = await getKV<string | null>(PIN_HASH, null);
  if (!saltB64 || !hash) return false;
  const candidate = await derive(pin, fromB64(saltB64));
  // Constant-time-ish compare
  if (candidate.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < hash.length; i++) diff |= candidate.charCodeAt(i) ^ hash.charCodeAt(i);
  const ok = diff === 0;
  if (ok) await markUnlocked();
  return ok;
}

export async function clearPin(): Promise<void> {
  await db.kv.delete(PIN_HASH);
  await db.kv.delete(PIN_SALT);
}

/* --------------------------- WebAuthn ---------------------------- */

export function webAuthnSupported(): boolean {
  return typeof window !== "undefined" && !!window.PublicKeyCredential;
}

export async function platformAuthenticatorAvailable(): Promise<boolean> {
  if (!webAuthnSupported()) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/** Enrol Face ID / fingerprint as a device unlock method. */
export async function enrolBiometric(userEmail: string): Promise<boolean> {
  if (!(await platformAuthenticatorAvailable())) return false;
  const challenge = crypto.getRandomValues(new Uint8Array(32));
  const userId = crypto.getRandomValues(new Uint8Array(16));

  try {
    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: process.env.NEXT_PUBLIC_WEBAUTHN_RP_NAME || "Gym Tracker",
          id: process.env.NEXT_PUBLIC_WEBAUTHN_RP_ID || window.location.hostname,
        },
        user: { id: userId, name: userEmail, displayName: userEmail },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 }, // ES256
          { type: "public-key", alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          userVerification: "required",
          residentKey: "preferred",
        },
        timeout: 60_000,
        attestation: "none",
      },
    })) as PublicKeyCredential | null;

    if (!cred) return false;
    await setKV(WEBAUTHN_ID, b64(cred.rawId));
    await markUnlocked();
    return true;
  } catch (err) {
    console.warn("[auth] biometric enrolment failed", err);
    return false;
  }
}

export async function hasBiometric(): Promise<boolean> {
  return (await getKV<string | null>(WEBAUTHN_ID, null)) !== null;
}

export async function unlockWithBiometric(): Promise<boolean> {
  const idB64 = await getKV<string | null>(WEBAUTHN_ID, null);
  if (!idB64) return false;
  const challenge = crypto.getRandomValues(new Uint8Array(32));

  try {
    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        allowCredentials: [{ id: fromB64(idB64).buffer as ArrayBuffer, type: "public-key" }],
        userVerification: "required",
        timeout: 60_000,
        rpId: process.env.NEXT_PUBLIC_WEBAUTHN_RP_ID || window.location.hostname,
      },
    });
    if (!assertion) return false;
    await markUnlocked();
    return true;
  } catch (err) {
    console.warn("[auth] biometric unlock failed", err);
    return false;
  }
}

export async function clearBiometric(): Promise<void> {
  await db.kv.delete(WEBAUTHN_ID);
}

/* ---------------------------- Gate ------------------------------- */

export async function markUnlocked(): Promise<void> {
  await setKV(UNLOCKED_UNTIL, Date.now() + LOCK_AFTER_MS);
}

export async function isUnlocked(): Promise<boolean> {
  const until = await getKV<number>(UNLOCKED_UNTIL, 0);
  return Date.now() < until;
}

export async function lock(): Promise<void> {
  await setKV(UNLOCKED_UNTIL, 0);
}

/** Any device lock configured at all? */
export async function lockConfigured(): Promise<boolean> {
  return (await hasPin()) || (await hasBiometric());
}

/* ---------------------------- Session ---------------------------- */

export async function signIn(email: string, password: string) {
  const { data, error } = await supabase().auth.signInWithPassword({ email, password });
  if (error) throw error;
  await markUnlocked();
  return data;
}

export async function signUp(email: string, password: string) {
  const { data, error } = await supabase().auth.signUp({ email, password });
  if (error) throw error;
  await markUnlocked();
  return data;
}

export async function signOut() {
  await lock();
  await supabase().auth.signOut();
}

export async function currentUser() {
  const { data } = await supabase().auth.getUser();
  return data.user;
}
