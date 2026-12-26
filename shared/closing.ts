import type { Product } from "./contracts";
import { takeFifo, type BreadLot } from "./bread-stock";
import type { ProcessedStock } from "./processed-stock";
import { isRecordedUnitCount } from "./shifts";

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

export function emptyAllocation(): Allocation {
  return { stored: 0, processed: 0, redirected: 0, discarded: 0 };
}

export function isClosingAllocation(value: unknown): value is Allocation {
  return typeof value === "object" && value !== null
    && closingActions.every(({ key }) => isRecordedUnitCount(Reflect.get(value, key)));
}

export function allocatedUnits(allocation: Allocation) {
  return closingActions.reduce((total, { key }) => total + allocation[key], 0);
}

function estimateDiscardedCost({ lots, unitCostIdr }: ClosingItem, discardedUnits: number) {
  if (discardedUnits <= 0) return 0;
  if (!lots?.length) return unitCostIdr === null ? null : unitCostIdr * discardedUnits;

  let costIdr = 0;
  let countedUnits = 0;
  for (const { lotId, units } of takeFifo(lots, discardedUnits)) {
    const lotCostIdr = lots.find(({ id }) => id === lotId)?.unitCostIdr;
    if (lotCostIdr == null) return null;
    costIdr += lotCostIdr * units;
    countedUnits += units;
  }
  return countedUnits === discardedUnits ? costIdr : null;
}

export function summarizeClosing(items: ClosingItem[], allocations: Record<string, Allocation>) {
  const units = emptyAllocation();
  let wasteCostIdr: number | null = 0;

  for (const item of items) {
    const allocation = allocations[item.product.code];
    for (const { key } of closingActions) units[key] += allocation[key];
    if (wasteCostIdr === null) continue;
    const productWasteCostIdr = estimateDiscardedCost(item, allocation.discarded);
    wasteCostIdr = productWasteCostIdr === null ? null : wasteCostIdr + productWasteCostIdr;
  }

  return { units, wasteCostIdr };
}
