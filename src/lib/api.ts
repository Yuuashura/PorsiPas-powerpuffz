import { useCallback, useEffect, useState } from "react";
import { changeNow } from "./list-change";

/** The server refused the request. It names the field when one field alone is to blame, and the seconds to wait when there is a limit. */
export class RequestRefused extends Error {
  readonly field?: string;
  readonly retryAfter?: number;
  constructor({ message, field, retryAfter }: { message?: string; field?: string; retryAfter?: number } = {}) {
    super(message ?? "PorsiPas belum dapat memuat data.");
    this.field = field;
    this.retryAfter = retryAfter;
  }
}

export async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  if (!response.ok) {
    if (response.status === 401 && !url.startsWith("/api/session")) window.dispatchEvent(new Event("porsipas-session-expired"));
    throw new RequestRefused(await response.json().catch(() => undefined));
  }
  return response.json();
}

/** `commit` decides how a result reaches the page. Lists pass `changeList`, so their entries move to their new places. */
export function useApiData<T>(url: string, commit = changeNow) {
  const [data, setData] = useState<T>();
  const [status, setStatus] = useState({ error: "", reloading: false });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<T>(url, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        commit(() => {
          setData(result);
          setStatus({ error: "", reloading: false });
        });
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setStatus({ error: error.message, reloading: false });
      });
    return () => controller.abort();
  }, [url, version, commit]);

  const reload = useCallback(() => {
    setStatus({ error: "", reloading: true });
    setVersion((previous) => previous + 1);
  }, []);

  return { data, setData, ...status, reload };
}
