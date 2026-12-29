import { isIntegerInRange, MAX_POSTGRES_INTEGER } from "./counts";

export const MAX_STOCK_GRAMS = MAX_POSTGRES_INTEGER;
export const MAX_STOCK_NOTE_LENGTH = 240;
// Applies to one kilogram of material and to one bread. A higher number is almost certainly a typing mistake.
export const MAX_COST_IDR = 100_000_000;

export type MaterialStock = {
  code: string;
  name: string;
  stockGrams: number;
  costPerKgIdr?: number | null;
};

export type PricedMaterial = MaterialStock & { costPerKgIdr: number };

export type AdjustmentKind = "receipt" | "correction";

type AdjustmentInput = { id: string; materialCode: string; grams: number; note: string };
/** Every purchase keeps its own price, because each shop asks a different one. Null means the bakery does not track prices. */
type ReceiptPrice = { costPerKgIdr: number | null };

export type StockAdjustment = AdjustmentInput & (
  { kind: "receipt" } & ReceiptPrice | { kind: "correction"; expectedGrams: number }
);

export const movementKinds = [
  { kind: "receipt", label: "Bahan masuk" },
  { kind: "correction", label: "Koreksi stok" },
  { kind: "usage", label: "Pemakaian produksi" },
] as const;
export type MovementKind = (typeof movementKinds)[number]["kind"];

export type StockMovement = {
  id: string;
  materialCode: string;
  materialName: string;
  kind: MovementKind;
  beforeGrams: number;
  afterGrams: number;
  note: string;
  costPerKgIdr: number | null;
  recordedAt: string;
};

export const purchaseCostIdr = (grams: number, costPerKgIdr: number) => Math.round(grams * costPerKgIdr / 1000);

export function isStockGrams(value: unknown): value is number {
  return isIntegerInRange(value, 0, MAX_STOCK_GRAMS);
}

export function isCostIdr(value: unknown): value is number {
  return isIntegerInRange(value, 0, MAX_COST_IDR);
}

export function stockAfterAdjustment(stockGrams: number, kind: AdjustmentKind, grams: number) {
  return kind === "receipt" ? stockGrams + grams : grams;
}

export function buildStockAdjustment(
  { costPerKgIdr, ...input }: AdjustmentInput & ReceiptPrice, kind: unknown, expectedGrams: unknown,
): StockAdjustment | null {
  const note = input.note.trim();
  if (!isStockGrams(input.grams) || note.length > MAX_STOCK_NOTE_LENGTH) return null;
  if (kind === "receipt" && input.grams > 0) return { ...input, note, kind, costPerKgIdr };
  if (kind === "correction" && isStockGrams(expectedGrams) && note) {
    return { ...input, note, kind, expectedGrams };
  }
  return null;
}
