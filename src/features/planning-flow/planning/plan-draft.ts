import {
  batchChoices, canEditPlan, draftTrays, maxDraftTrays, summarizePlan, type DraftSelection, type TraySelection,
} from "../../../../shared/planning";
import type { ProductionDay, ProductionProduct } from "../../../../shared/production";

type PlanChoices = { activeCode: string; selection: TraySelection };
export type PendingPlan = PlanChoices & { businessDate: string };
type PlanDraft = PlanChoices & { acknowledgedWarning: string | null };

function initialTrays(product: ProductionProduct) {
  if (product.plan) return draftTrays(product);
  const smallerBatch = batchChoices(product)[0]?.trays ?? 0;
  return Math.min(maxDraftTrays(product), smallerBatch);
}

export function startPlan(day: ProductionDay, productCode: string | null, pending: PendingPlan | null): PlanDraft {
  const saved: PlanChoices = pending?.businessDate === day.businessDate
    ? pending : { activeCode: "", selection: {} };
  const selection: TraySelection = {};
  for (const product of day.products.filter(canEditPlan)) {
    selection[product.code] = saved.selection[product.code] ?? initialTrays(product);
  }
  const requested = productCode ?? saved.activeCode;
  const active = day.products.find(product => product.code === requested) ?? day.products[0];
  return { activeCode: active?.code ?? "", selection, acknowledgedWarning: null };
}

export function assessPlan(day: ProductionDay, selection: TraySelection, acknowledgedWarning: string | null) {
  const summary = summarizePlan(day, selection);
  const warning = summary.hasShortage ? JSON.stringify([summary.missingRecipe, summary.shortages]) : null;
  const acknowledgeShortage = warning !== null && warning === acknowledgedWarning;
  const selections: DraftSelection[] = day.products.filter(canEditPlan).map(product => ({
    productCode: product.code, trays: selection[product.code] ?? draftTrays(product),
    previousTrays: product.plan?.plannedTrays ?? null, usedTrays: product.plan?.usedTrays ?? 0,
  }));
  const changesSavedPlan = selections.some(({ previousTrays, usedTrays, trays }) =>
    previousTrays !== null && previousTrays !== usedTrays + trays);
  const ready = !day.closed && selections.length > 0 && !summary.capacityExceeded && (!warning || acknowledgeShortage);
  return { summary, warning, ready, changesSavedPlan, payload: { selections, acknowledgeShortage } };
}
