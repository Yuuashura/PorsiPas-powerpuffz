import { useEffect, useState } from "react";
import type { Lock } from "./code-request";

/** Reads the clock on every tick instead of counting ticks, because a sleeping phone skips them. Give the component a new key for a new moment. */
export function useSecondsLeft(until: number) {
  const [now, setNow] = useState(() => Date.now());
  const seconds = Math.max(0, Math.ceil((until - now) / 1000));
  const waiting = seconds > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [waiting]);
  return seconds;
}

/** The reason a limit gave, for as long as the limit runs. */
export function useLockMessage(lock: Lock | null) {
  const secondsLeft = useSecondsLeft(lock?.until ?? 0);
  return lock && secondsLeft > 0 ? lock.message : "";
}
