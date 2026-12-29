import { isRecordedUnitCount } from "./counts";
import { materialCostIdr, type MaterialStock } from "./inventory";
import type { DayProduct } from "./operations";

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
  stages: { id: string; productCode: string; trays: number; units: number }[];
};

type MaterialAmounts = Record<string, number>;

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

function estimateStageCost(materials: RecipeMaterial[], usage: MaterialAmounts) {
  const costIdr = materialCostIdr(materials.map(({ code, costPerKgIdr }) => ({ grams: usage[code], costPerKgIdr })));
  return costIdr === null ? null : Math.round(costIdr);
}

export function costPerBreadIdr(costIdr: number, units: number) {
  return units > 0 ? Math.round(costIdr / units) : null;
}

export type ProductionStage = { id: string; productCode: string; trays: number; units: number; usage: MaterialAmounts };

export function assessStageUsage(materials: RecipeMaterial[], usage: MaterialAmounts) {
  const amounts = Object.values(usage);
  const complete = materials.length === amounts.length
    && materials.every(({ code }) => Object.hasOwn(usage, code))
    && amounts.every(isRecordedUnitCount) && amounts.some(grams => grams > 0);
  const shortages = materials.filter(({ code, stockGrams }) => usage[code] > stockGrams)
    .map(({ code, name, stockGrams }) => ({ code, name, missingGrams: usage[code] - stockGrams }));
  return { complete, shortages, costIdr: complete ? estimateStageCost(materials, usage) : null };
}
