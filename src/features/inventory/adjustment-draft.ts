import {
  buildStockAdjustment, isStockGrams, stockAfterAdjustment, type AdjustmentKind, type MaterialStock,
} from "../../../shared/inventory";

export function newAdjustment(kind: AdjustmentKind) {
  return { id: crypto.randomUUID(), kind, quantity: "", note: "" };
}

export function assessAdjustment(material: MaterialStock, draft: ReturnType<typeof newAdjustment>) {
  const { id, kind, quantity, note } = draft;
  const grams = Number(quantity);
  const afterGrams = stockAfterAdjustment(material.stockGrams, kind, grams);
  const changesStock = quantity !== "" && isStockGrams(grams) && isStockGrams(afterGrams) && afterGrams !== material.stockGrams;
  if (!changesStock) return { afterGrams: null, adjustment: null };
  const adjustment = buildStockAdjustment({ id, materialCode: material.code, grams, note }, kind, material.stockGrams);
  return { afterGrams, adjustment };
}
