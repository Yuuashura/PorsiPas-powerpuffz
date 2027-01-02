import {
  batchChoices, canEditPlan, draftTrays, isPlanDecision, maxDraftTrays, productionNeed, summarizePlan,
  type DraftSelection, type recommendAlternative, type TraySelection,
} from "../../../../shared/planning";
import type { ProductionDay, ProductionProduct } from "../../../../shared/production";
import { formatNumber } from "../../../lib/format";

/** Chosen trays, with what each product needed and had planned at the moment of choosing. */
export type PlanChoices = {
  businessDate: string; activeCode: string; selection: TraySelection; basis: Record<string, string>;
};
/** `emptied` means that the number field of the open product was cleared and waits for another number. */
type PlanDraft = PlanChoices & { acknowledgedWarning: string | null; emptied: boolean };

function choiceBasis(product: ProductionProduct) {
  const { plan } = product;
  return `${productionNeed(product)} roti, ${plan ? `${plan.plannedTrays}/${plan.usedTrays}` : "tanpa rencana"}`;
}

export function planBasis(day: ProductionDay) {
  return Object.fromEntries(day.products.map(product => [product.code, choiceBasis(product)]));
}

/** Meeting the demand comes first, as it does in the alternative. Whoever wants less surplus picks the smaller batch. */
function initialTrays(product: ProductionProduct) {
  if (product.plan) return draftTrays(product);
  const largerBatch = batchChoices(product).at(-1)?.trays ?? 0;
  return Math.min(maxDraftTrays(product), largerBatch);
}

/**
 * Drops a choice once the plan or the need of its product changed on another page or device. Otherwise trays that were recorded in
 * the meantime would be planned a second time, a newer decision would be overwritten, and a new forecast would get the old trays.
 */
export function currentSelection(day: ProductionDay, choices: PlanChoices | null): TraySelection {
  const { selection = {}, basis = {} } = choices?.businessDate === day.businessDate ? choices : {};
  return Object.fromEntries(day.products.filter(canEditPlan).map((product) => {
    const chosen = basis[product.code] === choiceBasis(product) ? selection[product.code] : undefined;
    return [product.code, chosen ?? initialTrays(product)];
  }));
}

/** The trays of the best plan for all products together. Left out when the search stopped early, and for a product without a recipe to check. */
export function recommendedTrays(best: ReturnType<typeof recommendAlternative>, { code, materials }: ProductionProduct) {
  return best?.complete && materials.length ? best.selection[code] : undefined;
}

export function startPlan(day: ProductionDay, productCode: string | null, pending: PlanChoices | null): PlanDraft {
  const requested = productCode ?? pending?.activeCode;
  const active = day.products.find(product => product.code === requested) ?? day.products[0];
  return {
    businessDate: day.businessDate, activeCode: active?.code ?? "",
    selection: currentSelection(day, pending), basis: planBasis(day), acknowledgedWarning: null, emptied: false,
  };
}

/** Names the plans that saving would change and the products it would leave unmade, so neither happens unnoticed. */
function describeChanges(products: ProductionProduct[], selections: DraftSelection[]) {
  return products.flatMap((product) => {
    const selection = selections.find(({ productCode }) => productCode === product.code);
    if (!selection) return [];
    const { previousTrays, trays } = selection;
    if (previousTrays === null) {
      const need = productionNeed(product) ?? 0;
      return trays === 0 && need > 0 ? [`${product.name} tidak dibuat, kurang ${formatNumber(need)} roti.`] : [];
    }
    const total = selection.usedTrays + trays;
    return total === previousTrays ? []
      : [`${product.name} dari ${formatNumber(previousTrays)} menjadi ${formatNumber(total)} loyang.`];
  });
}

export function assessPlan(day: ProductionDay, selection: TraySelection, acknowledgedWarning: string | null) {
  const summary = summarizePlan(day, selection);
  const warning = summary.hasShortage ? JSON.stringify([summary.missingRecipe, summary.shortages]) : null;
  const acknowledgeShortage = warning !== null && warning === acknowledgedWarning;
  // Judged by the need on this page. Another device may raise the forecast before the plan is saved.
  const decided = day.products.filter(product => canEditPlan(product) && isPlanDecision(product, selection[product.code] ?? 0));
  const selections: DraftSelection[] = decided.map(product => ({
    productCode: product.code, trays: selection[product.code] ?? draftTrays(product),
    previousTrays: product.plan?.plannedTrays ?? null, usedTrays: product.plan?.usedTrays ?? 0,
  }));
  const canSave = !day.closed && selections.length > 0 && !summary.capacityExceeded;
  // An alternative serves the forecast, so it has nothing to offer once only extra trays are planned.
  const needsAlternative = (summary.hasShortage || summary.capacityExceeded)
    && day.products.some(product => canEditPlan(product) && productionNeed(product));
  return {
    summary, warning, canSave, ready: canSave && (!warning || acknowledgeShortage), needsAlternative,
    changes: describeChanges(day.products, selections),
    payload: { selections, acknowledgeShortage },
  };
}
