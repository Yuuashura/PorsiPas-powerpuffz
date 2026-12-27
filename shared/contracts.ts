import type { ProcessedStock } from "./processed-stock";

export type Product = {
  code: string;
  name: string;
  kind: "Manis" | "Gurih" | "Olahan";
  variety: string;
  photoIndex: number | null;
  photoData?: string | null;
};

export type PlannedProduct = Product & {
  forecastUnits: number | null;
  morningUnits: number;
  plannedUnits: number;
  plannedTrays: number;
};

export type DashboardData = {
  bakeryName: string;
  businessDate: string | null;
  products: PlannedProduct[];
  processedProducts: ProcessedStock[];
  setup: { trayCapacity: number | null; hasMaterials: boolean; hasRecipes: boolean };
  workflow: { hasForecast: boolean; needsPlanning: boolean; remainingTrays: number };
  morningUnits: number;
  morningConfirmed: boolean;
  soldUnits: number;
  availableUnits: number;
  closed: boolean;
};
