import type { ProductionDay } from "../../../../shared/production";
import { useApiData } from "../../../lib/api";
import { useStockRefresh } from "../../../lib/stock-refresh";

export function useProductionDay() {
  const production = useApiData<ProductionDay | null>("/api/production");
  useStockRefresh(production.reload);
  return production;
}
