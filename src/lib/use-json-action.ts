import { useRef, useState } from "react";
import { apiRequest } from "./api";

export function useJsonAction() {
  const pending = useRef(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function send<T>(url: string, body: object = {}, method = "POST"): Promise<T | undefined> {
    if (pending.current) return;
    pending.current = true;
    setSending(true);
    setError("");
    try {
      return await apiRequest<T>(url, {
        method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Perubahan belum tersimpan.");
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  return { send, sending, error };
}
