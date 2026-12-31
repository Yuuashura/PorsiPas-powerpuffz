import { useEffect } from "react";

const stockChangeKey = "porsipas-material-stock-change";

/** Tells the other tabs of this browser that stock changed here. */
export function notifyStockChange() {
  try {
    window.localStorage.setItem(stockChangeKey, crypto.randomUUID());
  } catch {
    // Focus refresh still works when browser storage is disabled.
  }
}

/** Reads the stock again when another tab changed it, and whenever someone returns to this one, because other devices sell and bake too. */
export function useStockRefresh(reload: () => void) {
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === stockChangeKey) reload();
    }

    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", reload);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", reload);
    };
  }, [reload]);
}
