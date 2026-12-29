import type { DashboardData } from "../../../shared/contracts";
import { dailySteps } from "../../lib/daily-steps";

export function bakerySetupSteps(setup: DashboardData["setup"]) {
  return [
    { path: "/pengaturan", label: "Atur kapasitas oven", done: setup.trayCapacity !== null },
    { path: "/persediaan", label: "Daftarkan bahan dan harga", done: setup.hasMaterials },
    { path: "/produk", label: "Daftarkan produk dan resep", done: setup.hasRecipes },
  ];
}

export function nextDailyAction(data: DashboardData): { path: string; label: string } {
  const [morning, forecast, plan, production, sales, closing] = dailySteps;
  if (data.closed) return { path: closing.path, label: "Mulai hari berikutnya" };
  if (!data.morningConfirmed) return bakerySetupSteps(data.setup).find(({ done }) => !done) ?? morning;
  if (data.workflow.remainingTrays > 0) return production;
  if (!data.workflow.hasForecast) return forecast;
  if (data.workflow.needsPlanning) return plan;
  return data.availableUnits > 0 ? sales : closing;
}
