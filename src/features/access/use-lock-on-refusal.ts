import { useEffect, useEffectEvent } from "react";
import type { useJsonAction } from "../../components/use-json-action";
import { newLock, type Lock } from "./code-request";

/** Too many attempts lock a form for a while. `keepLock` stores the lock where a reload finds it again. */
export function useLockOnRefusal(refusal: ReturnType<typeof useJsonAction>["refusal"], keepLock: (lock: Lock) => void) {
  const keep = useEffectEvent(keepLock);
  useEffect(() => { if (refusal?.retryAfter) keep(newLock(refusal.message, refusal.retryAfter)); }, [refusal]);
}
