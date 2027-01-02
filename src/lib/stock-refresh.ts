import { useEffect } from "react";
import { notifyOtherTabs, useOtherTabs } from "./other-tabs";

const stockChangeKey = "porsipas-material-stock-change";

export const notifyStockChange = () => notifyOtherTabs(stockChangeKey);

/** Reads the stock again when another tab changed it, and whenever someone returns to this one, because other devices sell and bake too. */
export function useStockRefresh(reload: () => void) {
  useOtherTabs(stockChangeKey, reload);
  useEffect(() => {
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [reload]);
}
