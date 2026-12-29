import {
  buildStockAdjustment, isCostIdr, isStockGrams, purchaseCostIdr, stockAfterAdjustment, type AdjustmentKind, type MaterialStock,
} from "../../../shared/inventory";

/** `price` is null in the shift flow, which does not track prices. */
export function newAdjustment(kind: AdjustmentKind, price: string | null = null) {
  return { id: crypto.randomUUID(), kind, quantity: "", price, note: "" };
}

export type AdjustmentDraft = ReturnType<typeof newAdjustment>;

/** Undefined means the price still has to be filled in. Null means this change has no price. */
function readPrice({ kind, price }: AdjustmentDraft) {
  if (kind === "correction" || price === null) return null;
  return price !== "" && isCostIdr(Number(price)) ? Number(price) : undefined;
}

const nothingYet = { afterGrams: null, totalIdr: null, adjustment: null };

export function assessAdjustment(material: MaterialStock, draft: AdjustmentDraft) {
  const { id, kind, quantity, note } = draft;
  const grams = Number(quantity);
  const afterGrams = stockAfterAdjustment(material.stockGrams, kind, grams);
  const changesStock = quantity !== "" && isStockGrams(grams) && isStockGrams(afterGrams) && afterGrams !== material.stockGrams;
  if (!changesStock) return nothingYet;
  const costPerKgIdr = readPrice(draft);
  if (costPerKgIdr === undefined) return { ...nothingYet, afterGrams };
  const adjustment = buildStockAdjustment({ id, materialCode: material.code, grams, note, costPerKgIdr }, kind, material.stockGrams);
  return { afterGrams, totalIdr: costPerKgIdr === null ? null : purchaseCostIdr(grams, costPerKgIdr), adjustment };
}
