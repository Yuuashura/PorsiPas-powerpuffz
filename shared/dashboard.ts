import type { Product } from "./contracts";
import type { ProcessedStock } from "./processed-stock";
import type { DayOutcome } from "./reports";

export type PlannedProduct = Product & {
  forecastUnits: number | null;
  morningUnits: number;
  plannedUnits: number;
  plannedTrays: number;
};

export type DashboardData = {
  businessDate: string | null;
  products: PlannedProduct[];
  processedProducts: ProcessedStock[];
  /** The latest closed day, which is the day itself once it is closed. */
  lastDay: DayOutcome | null;
  setup: { trayCapacity: number | null; hasMaterials: boolean; hasRecipes: boolean };
  workflow: { hasForecast: boolean; needsPlanning: boolean; remainingTrays: number };
  morningUnits: number;
  morningConfirmed: boolean;
  soldUnits: number;
  availableUnits: number;
  closed: boolean;
};
