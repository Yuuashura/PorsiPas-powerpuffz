import type { DayProduct } from "./operations";
import type { MaterialStock } from "./inventory";

export const MAX_PLANNED_TRAYS = 1_000;

export type RecipeMaterial = MaterialStock & {
  gramsPerTray: number;
};

export type ProductionPlan = {
  productCode: string;
  plannedTrays: number;
  usedTrays: number;
  closed: boolean;
};

export type ProductionProduct = DayProduct & {
  forecastUnits: number | null;
  plan: ProductionPlan | null;
  materials: RecipeMaterial[];
};

export type ProductionDay = {
  businessDate: string;
  closed: boolean;
  trayCapacity: number | null;
  products: ProductionProduct[];
  stages: { id: string; productCode: string; trays: number; units: number; confirmedAt: string }[];
};

export type MaterialAmounts = Record<string, number>;

export function remainingPlanTrays(plan: ProductionPlan) {
  return Math.max(0, plan.plannedTrays - plan.usedTrays);
}

export function productionBalance(plan: ProductionPlan, unitsPerTray: number, producedUnits: number) {
  const plannedUnits = plan.plannedTrays * unitsPerTray;
  return {
    remainingTrays: remainingPlanTrays(plan),
    remainingUnits: Math.max(0, plannedUnits - producedUnits),
  };
}

export function estimateStageCost(materials: RecipeMaterial[], usage: MaterialAmounts) {
  let cost = 0;
  for (const { code, costPerKgIdr } of materials) {
    if (costPerKgIdr == null) return null;
    cost += usage[code] * costPerKgIdr / 1_000;
  }
  return Math.round(cost);
}
