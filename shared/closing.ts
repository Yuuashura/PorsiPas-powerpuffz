import type { Product } from "./contracts";

export const closingActions = [
  { key: "stored", label: "Simpan", summary: "Simpan untuk besok" },
  { key: "processed", label: "Olah", summary: "Jadi roti kering" },
  { key: "redirected", label: "Alihkan", summary: "Dialihkan" },
  { key: "discarded", label: "Dibuang", summary: "Dibuang" },
] as const;

export type ClosingAction = (typeof closingActions)[number]["key"];
export type Allocation = Record<ClosingAction, number>;
export type ClosingItem = {
  product: Product;
  morningUnits: number;
  morningConfirmed: boolean;
  producedUnits: number;
  soldUnits: number;
  remainingUnits: number;
  unitCostIdr: number | null;
  allocation: Allocation | null;
  confirmedProcessingUnits: number | null;
};

export type ClosingData = {
  businessDate: string;
  closed: boolean;
  items: ClosingItem[];
};

export type ClosingSelection = { productCode: string; allocation: Allocation };

export function allocatedUnits(allocation: Allocation) {
  return closingActions.reduce((total, { key }) => total + allocation[key], 0);
}

export function summarizeClosing(items: ClosingItem[], allocations: Record<string, Allocation>) {
  const units: Allocation = { stored: 0, processed: 0, redirected: 0, discarded: 0 };
  let wasteCostIdr: number | null = 0;

  for (const { product, unitCostIdr } of items) {
    const allocation = allocations[product.code];
    for (const { key } of closingActions) units[key] += allocation[key];
    if (allocation.discarded > 0 && wasteCostIdr !== null) {
      wasteCostIdr = unitCostIdr === null ? null : wasteCostIdr + allocation.discarded * unitCostIdr;
    }
  }

  return { units, wasteCostIdr };
}
