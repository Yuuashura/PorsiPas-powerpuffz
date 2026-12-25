import { useRef, useState } from "react";
import { apiRequest } from "./api";

export function useJsonAction() {
  const requestPending = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function send<T>(url: string, body: object = {}, method = "POST"): Promise<T | undefined> {
    if (requestPending.current) return;
    requestPending.current = true;
    setSending(true);
    setError("");
    try {
      return await apiRequest<T>(url, {
        method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Perubahan belum tersimpan.");
    } finally {
      requestPending.current = false;
      setSending(false);
    }
  }

  return { send, sending, error, clearError: () => setError("") };
}
