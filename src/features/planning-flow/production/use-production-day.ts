import type { ProductionDay } from "../../../../shared/production";
import { useApiData } from "../../../lib/api";
import { useMaterialStockRefresh } from "../../../lib/material-stock-change";

export function useProductionDay() {
  const production = useApiData<ProductionDay | null>("/api/production");
  useMaterialStockRefresh(production.reload);
  return production;
}
