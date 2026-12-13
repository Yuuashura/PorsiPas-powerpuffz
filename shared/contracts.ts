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
  dryStockPieces: number;
  morningUnits: number;
  morningConfirmed: boolean;
  soldUnits: number;
  availableUnits: number;
  closed: boolean;
};

export type DryingBatch = {
  id: string;
  businessDate: string;
  outputProduct: Product;
  sources: (Product & { inputUnits: number; origins?: { originDate: string; units: number }[] })[];
  outputPieces: number | null;
  confirmedAt: string | null;
  discardedUnits: number;
  wasteCostIdr: number | null;
};

export type DryingData = {
  batch: DryingBatch | null;
  dryStockPieces: number;
  pendingBatches: Pick<DryingBatch, "id" | "businessDate">[];
};

export const MAX_DRY_PIECES = 1_000_000;
