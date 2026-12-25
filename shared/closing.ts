import type { Product } from "./contracts";
import { takeFifo, type BreadLot } from "./bread-stock";
import type { ProcessedStock } from "./processed-stock";

export const closingActions = [
  { key: "stored", label: "Simpan", summary: "Simpan untuk besok" },
  { key: "processed", label: "Olah", summary: "Masuk olahan" },
  { key: "redirected", label: "Alihkan", summary: "Donasi, promo, atau konsumsi internal" },
  { key: "discarded", label: "Dibuang", summary: "Dibuang" },
] as const;

export type ClosingAction = (typeof closingActions)[number]["key"];
export type Allocation = Record<ClosingAction, number>;
export type ClosingItem = {
  lots?: BreadLot[];
  product: Product;
  morningUnits: number;
  morningConfirmed: boolean;
  producedUnits: number;
  soldUnits: number;
  remainingUnits: number;
  unitCostIdr: number | null;
  allocation: Allocation | null;
  targetCode: string | null;
};

export type ClosingData = {
  businessDate: string;
  closed: boolean;
  wasteCostIdr?: number | null;
  items: ClosingItem[];
  targets: ProcessedStock[];
  materialUsage: { code: string; name: string; grams: number }[];
};

export type ClosingSelection = { productCode: string; allocation: Allocation; targetCode: string | null };

export function allocatedUnits(allocation: Allocation) {
  return closingActions.reduce((total, { key }) => total + allocation[key], 0);
}

export function summarizeClosing(items: ClosingItem[], allocations: Record<string, Allocation>) {
  const units: Allocation = { stored: 0, processed: 0, redirected: 0, discarded: 0 };
  let wasteCostIdr: number | null = 0;

  for (const { product, unitCostIdr, lots } of items) {
    const allocation = allocations[product.code];
    for (const { key } of closingActions) units[key] += allocation[key];
    if (allocation.discarded > 0 && wasteCostIdr !== null) {
      if (!lots?.length) {
        wasteCostIdr = unitCostIdr === null ? null : wasteCostIdr + allocation.discarded * unitCostIdr;
        continue;
      }
      const portions = takeFifo(lots, allocation.discarded);
      if (portions.reduce((sum, portion) => sum + portion.units, 0) !== allocation.discarded) {
        wasteCostIdr = null;
        continue;
      }
      for (const portion of portions) {
        const cost = lots.find(({ id }) => id === portion.lotId)?.unitCostIdr;
        if (cost === undefined || cost === null) {
          wasteCostIdr = null;
          break;
        }
        wasteCostIdr += cost * portion.units;
      }
    }
  }

  return { units, wasteCostIdr };
}
