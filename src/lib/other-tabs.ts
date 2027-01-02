import { useEffect } from "react";

/** Tells the other tabs of this browser that something changed here. */
export function notifyOtherTabs(key: string) {
  try {
    window.localStorage.setItem(key, crypto.randomUUID());
  } catch {
    // Someone can switch browser storage off. The other tabs then find out on their next request.
  }
}

/** Runs `react` when another tab sent this key. The tab that sent it hears nothing. */
export function useOtherTabs(key: string, react: () => void) {
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === key) react();
    }

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key, react]);
}
