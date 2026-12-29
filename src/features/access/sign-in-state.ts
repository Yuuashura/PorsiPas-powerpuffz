import { useLocation, useNavigate } from "react-router-dom";
import { readCodeRequest, readLock, type CodeRequest, type Lock } from "./code-request";

type SignInLock = Lock & { identifier: string };
type SignInState = { verification?: CodeRequest | null; lock?: SignInLock | null };

function readSignInLock(value: unknown): SignInLock | null {
  const lock = readLock(value);
  const { identifier } = (value ?? {}) as Partial<SignInLock>;
  return lock && typeof identifier === "string" ? { ...lock, identifier } : null;
}

export function readSignInState(state: unknown): SignInState {
  if (typeof state !== "object" || state === null) return {};
  const { verification, lock } = state as { verification?: unknown; lock?: unknown };
  return { verification: readCodeRequest(verification), lock: readSignInLock(lock) };
}

/** The history entry keeps the open dialog and the countdown through a reload. */
export function useSignInState() {
  const navigate = useNavigate();
  const { pathname, search, state } = useLocation();
  const keep = (next: SignInState | null) => navigate({ pathname, search }, { replace: true, state: next });
  return { ...readSignInState(state), keep };
}
