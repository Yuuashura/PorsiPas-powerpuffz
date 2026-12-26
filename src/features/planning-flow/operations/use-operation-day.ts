import type { OperationDay } from "../../../../shared/operations";
import { useApiData } from "../../../lib/api";
import { useJsonAction } from "../../../lib/use-json-action";

export function useOperationDay() {
  return useApiData<OperationDay | null>("/api/operation-days/current");
}

export function useOperationWrite(businessDate: string) {
  const { send, sending, error } = useJsonAction();

  async function save(
    action: "morning" | "sales" | "stockout" | "next" | "forecast" | "production-stage" | "production-close" | "production-draft",
    body: object = {},
  ) {
    const result = await send(`/api/operation-days/${businessDate}/${action}`, body);
    return result !== undefined;
  }

  return { save, sending, error };
}
