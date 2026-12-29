import { RESEND_SECONDS } from "../../../shared/accounts";

/** Moments on the clock instead of seconds, so a reload continues a countdown instead of starting it again. */
export type Lock = { message: string; until: number };
export type CodeRequest = { token: string; email: string; resendAt: number; lock: Lock | null };

const secondsFromNow = (seconds: number) => Date.now() + seconds * 1000;

export const newLock = (message: string, seconds: number): Lock => ({ message, until: secondsFromNow(seconds) });

/** A lock belongs to the address, so a new code for the same address keeps it. */
export function newCodeRequest(token: string, email: string, lock: Lock | null = null): CodeRequest {
  return { token, email, resendAt: secondsFromNow(RESEND_SECONDS), lock };
}

export function readLock(value: unknown): Lock | null {
  if (typeof value !== "object" || value === null) return null;
  const { message, until } = value as Partial<Lock>;
  return typeof message === "string" && typeof until === "number" ? { message, until } : null;
}

/** The request travels in the history entry, so it survives a reload while the visitor opens their mail app and never shows in the address. */
export function readCodeRequest(state: unknown): CodeRequest | null {
  if (typeof state !== "object" || state === null) return null;
  const { token, email, resendAt = 0, lock } = state as Partial<CodeRequest>;
  return typeof token === "string" && typeof email === "string" && typeof resendAt === "number"
    ? { token, email, resendAt, lock: readLock(lock) } : null;
}
