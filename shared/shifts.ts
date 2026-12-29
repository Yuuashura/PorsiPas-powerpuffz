import type { Product } from "./contracts";

export type ShiftEnding = "handover" | "closing";
type StockCount = { physicalUnits: number; dryingUnits: number };
export type ShiftStock = StockCount & { productCode: string };
export type MaterialUse = { materialCode: string; usedGrams: number };
export type ShiftSubmission = {
  id: string;
  revision: number;
  ending: ShiftEnding;
  counts: ShiftStock[];
  usage: MaterialUse[];
};
export type ShiftInfo = {
  shiftNumber: number;
  endedAt: string | null;
  ending: ShiftEnding | null;
  revision: number;
};
type CountedStock = { physicalUnits: number; carriedUnits: number };

export function getCarriedStockUnits(physicalUnits: number, dryingUnits: number) {
  return physicalUnits - dryingUnits;
}

export type ProductWithRawStockCount<T> = Omit<T, "latestStock"> & { stockCount: StockCount | null };

export function withLatestStock<T extends { stockCount: StockCount | null }>({ stockCount, ...productTotals }: T) {
  const latestStock = stockCount === null ? null : {
    physicalUnits: stockCount.physicalUnits,
    carriedUnits: getCarriedStockUnits(stockCount.physicalUnits, stockCount.dryingUnits),
  };
  return { ...productTotals, latestStock };
}

export type ShiftProduct = {
  product: Product;
  producedUnits: number;
  shiftProducedUnits: number;
  latestStock: CountedStock | null;
};
export type ProductionDashboard = {
  businessDate: string;
  shift: ShiftInfo | null;
  products: ShiftProduct[];
  pendingBatches: number;
};
export type DryingBatch = {
  id: string;
  businessDate: string;
  sourceShift: number | null;
  outputPackages: number | null;
  outputPieces: number | null;
  inputs: { productCode: string; name: string; units: number }[];
};
export type ReportProduct = {
  productCode: string;
  name: string;
  producedUnits: number;
  dryingUnits: number;
  latestStock: CountedStock | null;
};
export type ReportShift = {
  shiftNumber: number;
  endedAt: string | null;
  ending: ShiftEnding | null;
  products: ReportProduct[];
};
export type ProductionReport = {
  dates: string[];
  day: {
    businessDate: string;
    shifts: ReportShift[];
    products: ReportProduct[];
    legacyProducts: ReportProduct[];
    materials: { materialCode: string; name: string; receivedGrams: number; usedGrams: number | null }[];
    batches: DryingBatch[];
  } | null;
};
