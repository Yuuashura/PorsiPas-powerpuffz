import type { OperationDay } from "../../../../shared/operations";
import { useApiData } from "../../../lib/api";
import { useStockRefresh } from "../../../lib/stock-refresh";
import { useJsonAction } from "../../../components/use-json-action";

export function useOperationDay() {
  const day = useApiData<OperationDay | null>("/api/operation-days/current");
  useStockRefresh(day.reload);
  return day;
}

export function useOperationWrite(businessDate: string) {
  const { send, sending } = useJsonAction();

  async function save(
    action: "morning" | "sales" | "stockout" | "next" | "forecast" | "production-stage" | "production-close" | "production-draft",
    body: object = {},
  ) {
    const result = await send(`/api/operation-days/${businessDate}/${action}`, body);
    return result !== undefined;
  }

  return { save, sending };
}
