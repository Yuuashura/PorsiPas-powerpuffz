import { useLocation } from "react-router-dom";

export function RouteSuccess() {
  const { state } = useLocation();
  return typeof state?.successMessage === "string" && (
    <p className="notice notice--success route-success" role="status">{state.successMessage}</p>
  );
}
