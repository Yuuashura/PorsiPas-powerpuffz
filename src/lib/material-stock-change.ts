import { useEffect } from "react";

const stockChangeKey = "porsipas-material-stock-change";

export function notifyMaterialStockChange() {
  try {
    window.localStorage.setItem(stockChangeKey, crypto.randomUUID());
  } catch {
    // Focus refresh still works when browser storage is disabled.
  }
}

export function useMaterialStockRefresh(reload: () => void) {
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
