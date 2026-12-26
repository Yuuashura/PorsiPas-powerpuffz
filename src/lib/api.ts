import { useCallback, useEffect, useState } from "react";

export async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: "no-store", ...init });
  if (!response.ok) {
    if (response.status === 401 && !url.startsWith("/api/session")) window.dispatchEvent(new Event("porsipas-session-expired"));
    const error = await response.json().catch(() => null);
    throw new Error(error?.message ?? "PorsiPas belum dapat memuat data.");
  }
  return response.json();
}

export function useApiData<T>(url: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiRequest<T>(url, { signal: controller.signal })
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setError(error.message);
      });
    return () => controller.abort();
  }, [url, version]);

  const reload = useCallback(() => {
    setError("");
    setVersion((previous) => previous + 1);
  }, []);

  return { data, setData, error, reload };
}
