import { isCatalogCode } from "./catalog";
import type { Product } from "./contracts";
import { fifoCostIdr, type BreadLot } from "./bread-stock";
import type { ProcessedStock } from "./processed-stock";
import { isRecordedUnitCount } from "./counts";

export const closingActions = [
  { key: "stored", label: "Simpan", summary: "Simpan untuk besok" },
  { key: "processed", label: "Olah", summary: "Masuk olahan" },
  { key: "redirected", label: "Alihkan", summary: "Donasi, promo, atau konsumsi internal" },
  { key: "discarded", label: "Buang", summary: "Dibuang" },
] as const;

type ClosingAction = (typeof closingActions)[number]["key"];
export type Allocation = Record<ClosingAction, number>;
export type ClosingItem = {
  lots?: BreadLot[];
  product: Product;
  morningUnits: number;
  morningConfirmed: boolean;
  morningWasteUnits: number;
  morningWasteCostIdr: number | null;
  producedUnits: number;
  soldUnits: number;
  /** The bread sold out, and nobody has noted yet how much more was asked for. */
  demandUnknown: boolean;
  remainingUnits: number;
  unitCostIdr: number | null;
  allocation: Allocation | null;
  targetCode: string | null;
};

export type ClosingData = {
  businessDate: string;
  closed: boolean;
  /** Stored when the day closed. Null while the day is open, or when part of the cost was unknown. */
  wasteCostIdr: number | null;
  items: ClosingItem[];
  targets: ProcessedStock[];
  materialUsage: { code: string; name: string; grams: number }[];
};

export type ClosingChoice = { allocation: Allocation; targetCode: string | null };
export type ClosingSelection = ClosingChoice & { productCode: string };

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
  return fifoCostIdr(lots, discardedUnits);
}

// Null means no processing. Undefined rejects a missing or malformed destination before any write.
export function processingTargetCode(processedUnits: number, targetCode: unknown): string | null | undefined {
  if (processedUnits === 0) return null;
  return isCatalogCode(targetCode) ? targetCode : undefined;
}

export function evaluateClosingItem(item: ClosingItem, choice: ClosingChoice, targets: ProcessedStock[]) {
  const { allocation } = choice;
  const targetCode = processingTargetCode(allocation.processed, choice.targetCode);
  const unallocatedUnits = item.remainingUnits - allocatedUnits(allocation);
  const needsTarget = allocation.processed > 0 && !targets.some(({ code }) => code === targetCode);
  return { ...item, allocation, targetCode: targetCode ?? null, unallocatedUnits, needsTarget };
}

export type ClosingRow = ReturnType<typeof evaluateClosingItem>;

export function totalAllocations(rows: Pick<ClosingItem, "allocation">[]) {
  const units = emptyAllocation();
  for (const { allocation } of rows) {
    if (!allocation) continue;
    for (const { key } of closingActions) units[key] += allocation[key];
  }
  return units;
}

/** Bread stored the day before that was no longer fit for sale in the morning. */
export function totalMorningWaste(items: Pick<ClosingItem, "morningWasteUnits" | "morningWasteCostIdr">[]) {
  return items.reduce<{ units: number; costIdr: number | null }>((total, { morningWasteUnits, morningWasteCostIdr }) => ({
    units: total.units + morningWasteUnits,
    costIdr: total.costIdr === null || morningWasteCostIdr === null ? null : total.costIdr + morningWasteCostIdr,
  }), { units: 0, costIdr: 0 });
}

export function estimateWasteCostIdr(items: (ClosingItem & ClosingChoice)[]) {
  let wasteCostIdr = 0;
  for (const item of items) {
    const costIdr = estimateDiscardedCost(item, item.allocation.discarded);
    if (costIdr === null) return null;
    wasteCostIdr += costIdr;
  }
  return wasteCostIdr;
}
