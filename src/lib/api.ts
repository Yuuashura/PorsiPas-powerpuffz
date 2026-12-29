import { useCallback, useEffect, useState } from "react";
import { changeNow } from "./list-change";

type Refusal = { message?: string; field?: string; retryAfter?: number };

/** The request did not succeed. The server names the field when one field alone is to blame, and the seconds to wait when there is a limit. */
export class RequestRefused extends Error {
  readonly field?: string;
  readonly retryAfter?: number;
  constructor({ message = "PorsiPas belum dapat memuat data.", field, retryAfter }: Refusal = {}) {
    super(message);
    this.field = field;
    this.retryAfter = retryAfter;
  }
}

/** The browser only gives a technical reason in English when there is no connection. */
function reportOffline(): never {
  throw new RequestRefused({ message: "PorsiPas tidak dapat terhubung. Periksa koneksi lalu coba lagi." });
}

export async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init }).catch(reportOffline);
  if (!response.ok) {
    if (response.status === 401 && !url.startsWith("/api/session")) window.dispatchEvent(new Event("porsipas-session-expired"));
    throw new RequestRefused(await response.json().catch(() => undefined));
  }
  return response.json();
}

/**
 * The answer on screen stays until the next one arrives, so a form keeps what was typed while `loading` is true or after an `error`.
 * `commit` decides how an answer reaches the page. Lists pass `changeList`, so their entries move to their new places.
 */
export function useApiData<T>(url: string, commit = changeNow) {
  const [data, setData] = useState<T>();
  const [version, setVersion] = useState(0);
  const request = `${version} ${url}`;
  const [answered, setAnswered] = useState({ request: "", error: "" });
  const loading = answered.request !== request;

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<T>(url, { signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        commit(() => {
          setData(result);
          setAnswered({ request, error: "" });
        });
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setAnswered({ request, error: error.message });
      });
    return () => controller.abort();
  }, [url, request, commit]);

  const reload = useCallback(() => setVersion((previous) => previous + 1), []);

  return { data, setData, loading, error: loading ? "" : answered.error, reload };
}

export type ApiData<T> = ReturnType<typeof useApiData<T>>;
