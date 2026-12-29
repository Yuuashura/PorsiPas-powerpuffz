import { useRef, useState } from "react";
import { useToast } from "../components/action-toast";
import { apiRequest, RequestRefused } from "./api";

export type FieldRefusal = { field: string; message: string; retryAfter?: number };

/** Failures show as a toast. A refusal that names a field is returned instead, because the form shows it beside that field. */
export function useJsonAction() {
  const requestPending = useRef(false);
  const [sending, setSending] = useState(false);
  const showToast = useToast();
  const [failureToast, setFailureToast] = useState<ReturnType<typeof showToast> | null>(null);
  const [refusal, setRefusal] = useState<FieldRefusal | null>(null);

  function clearFailure() {
    setRefusal(null);
    failureToast?.dismiss();
    setFailureToast(null);
  }

  async function send<T>(url: string, body: object = {}, method = "POST"): Promise<T | undefined> {
    if (requestPending.current) return;
    requestPending.current = true;
    setSending(true);
    clearFailure();
    try {
      return await apiRequest<T>(url, {
        method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
    } catch (failure) {
      if (failure instanceof RequestRefused && failure.field) {
        const { field, message, retryAfter } = failure;
        setRefusal({ field, message, retryAfter });
        return;
      }
      const message = failure instanceof TypeError ? "PorsiPas tidak dapat terhubung. Periksa koneksi lalu coba lagi."
        : failure instanceof Error ? failure.message : "Tindakan belum selesai. Coba lagi.";
      setFailureToast(showToast("error", message));
    } finally {
      requestPending.current = false;
      setSending(false);
    }
  }

  /** The reason to show beside one field, or an empty string. */
  const refusalOf = (field: string) => refusal?.field === field ? refusal.message : "";

  return { send, sending, failed: failureToast !== null, refusal, refusalOf, clearFailure };
}
