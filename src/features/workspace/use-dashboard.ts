import { useEffect, useEffectEvent } from "react";
import { useLocation } from "react-router-dom";
import { useApiData } from "../../lib/api";

/** Another device can write and a shift shop reaches a new day, so every page that opens asks for the current day again. */
export function useDashboard<Dashboard>() {
  const dashboard = useApiData<Dashboard>("/api/dashboard");
  const { pathname } = useLocation();
  const refresh = useEffectEvent(() => { if (dashboard.data) dashboard.reload(); });
  useEffect(() => refresh(), [pathname]);
  return dashboard;
}
