import { useRef, useState } from "react";
import type { OperationDay } from "../../../shared/operations";
import { apiRequest, useApiData } from "../../lib/api";

export function useOperationDay() {
  return useApiData<OperationDay | null>("/api/operation-days/current");
}

export function useOperationWrite(businessDate: string) {
  const pending = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function save(
    action: "morning" | "sales" | "stockout" | "next" | "forecast" | "production-plan" | "production-stage" | "production-close" | "production-draft",
    body: object = {},
  ) {
    if (pending.current) return false;
    pending.current = true;
    setSending(true);
    setError("");
    try {
      await apiRequest(`/api/operation-days/${businessDate}/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      return true;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Perubahan belum dapat disimpan.");
      return false;
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  return { save, sending, error };
}
