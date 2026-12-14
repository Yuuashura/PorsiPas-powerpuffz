import type { Product } from "./contracts";

export const MAX_BREAD_COUNT = 1_000_000;

export function isBreadCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_BREAD_COUNT;
}

export type ShiftEnding = "handover" | "closing";
export type ShiftStock = { productCode: string; physicalUnits: number; dryingUnits: number };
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
  openedAt: string;
  endedAt: string | null;
  ending: ShiftEnding | null;
  revision: number;
};
export type CountedStock = { physicalUnits: number; carriedUnits: number };
export type ProductionProduct = {
  product: Product;
  producedUnits: number;
  shiftProducedUnits: number;
  latestStock: CountedStock | null;
};
export type ProductionDashboard = {
  businessDate: string;
  shift: ShiftInfo | null;
  products: ProductionProduct[];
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
