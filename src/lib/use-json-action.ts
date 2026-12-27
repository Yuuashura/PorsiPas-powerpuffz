import { useRef, useState } from "react";
import { useToast } from "../components/action-toast";
import { apiRequest } from "./api";

export function useJsonAction() {
  const requestPending = useRef(false);
  const [sending, setSending] = useState(false);
  const showToast = useToast();
  const [failureToast, setFailureToast] = useState<ReturnType<typeof showToast> | null>(null);

  function clearFailure() {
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
      const message = failure instanceof TypeError ? "PorsiPas tidak dapat terhubung. Periksa koneksi lalu coba lagi."
        : failure instanceof Error ? failure.message : "Tindakan belum selesai. Coba lagi.";
      setFailureToast(showToast("error", message));
    } finally {
      requestPending.current = false;
      setSending(false);
    }
  }

  return { send, sending, failed: failureToast !== null, clearFailure };
}
