import { MAX_PLANNED_TRAYS, remainingPlanTrays, type ProductionDay, type ProductionProduct } from "./production";

export type TraySelection = Record<string, number>;
export type DraftSelection = { productCode: string; trays: number; previousTrays: number | null; usedTrays: number };

type ProductDemand = Pick<ProductionProduct, "forecastUnits" | "soldUnits" | "availableUnits">;
type BatchDemand = ProductDemand & Pick<ProductionProduct, "unitsPerTray">;

export function productionNeed(product: ProductDemand) {
  return product.forecastUnits === null
    ? null : Math.max(0, product.forecastUnits - product.soldUnits - product.availableUnits);
}

export function batchOutcome(product: BatchDemand, trays: number) {
  const produced = trays * product.unitsPerTray;
  const available = product.availableUnits + produced;
  const demandLeft = Math.max(0, (product.forecastUnits ?? 0) - product.soldUnits);
  return {
    trays, produced, available,
    shortage: Math.max(0, demandLeft - available),
    surplus: Math.max(0, available - demandLeft),
  };
}

export function batchChoices(product: BatchDemand) {
  const need = productionNeed(product);
  if (need === null) return [];
  const ratio = need / product.unitsPerTray;
  const trays = [Math.floor(ratio), Math.ceil(ratio)];
  return [...new Set(trays)].map((count) => batchOutcome(product, count));
}

export function canEditPlan(product: ProductionProduct) {
  return product.morningConfirmed && product.forecastUnits !== null && !product.plan?.closed;
}

export function maxDraftTrays(product: ProductionProduct) {
  return Math.max(0, MAX_PLANNED_TRAYS - (product.plan?.usedTrays ?? 0));
}

export function draftTrays({ plan }: Pick<ProductionProduct, "plan">) {
  return plan && !plan.closed ? remainingPlanTrays(plan) : 0;
}

/** 0 trays against a real need is a decision to keep. Without a need there is nothing to decide yet. */
export function isPlanDecision(product: ProductionProduct, trays: number) {
  return product.plan !== null || trays > 0 || (productionNeed(product) ?? 0) > 0;
}

type MaterialNeed = {
  code: string; name: string; neededGrams: number; stockGrams: number; shortageGrams: number;
  uses: { productName: string; grams: number }[];
};

function addMaterialDemand(materials: Map<string, MaterialNeed>, product: ProductionProduct, trays: number) {
  for (const material of product.materials) {
    const uses = [...materials.get(material.code)?.uses ?? [], { productName: product.name, grams: trays * material.gramsPerTray }];
    const neededGrams = uses.reduce((sum, { grams }) => sum + grams, 0);
    materials.set(material.code, {
      code: material.code, name: material.name, neededGrams, stockGrams: material.stockGrams,
      shortageGrams: Math.max(0, neededGrams - material.stockGrams), uses,
    });
  }
}

function additionalTrays(day: ProductionDay, product: ProductionProduct, selection: TraySelection) {
  if (day.closed || product.plan?.closed) return 0;
  return selection[product.code] ?? draftTrays(product);
}

/** Planned trays the kitchen has not recorded yet. A closed plan or day asks for nothing more. */
export function traysLeft(day: ProductionDay, product: ProductionProduct) {
  return additionalTrays(day, product, {});
}

export function bakingTarget(day: ProductionDay) {
  const target = { plannedUnits: 0, producedUnits: 0, traysLeft: 0, unitsLeft: 0 };
  for (const product of day.products) {
    const trays = traysLeft(day, product);
    target.plannedUnits += (product.plan?.plannedTrays ?? 0) * product.unitsPerTray;
    target.producedUnits += product.producedUnits;
    target.traysLeft += trays;
    target.unitsLeft += trays * product.unitsPerTray;
  }
  return target;
}

/** Without a capacity the oven sets no limit. Baking nothing more always fits, also after the capacity was lowered during the day. */
export function exceedsOven(trayCapacity: number | null, usedTrays: number, moreTrays: number) {
  return trayCapacity !== null && moreTrays > 0 && usedTrays + moreTrays > trayCapacity;
}

export function summarizePlan(day: ProductionDay, selection: TraySelection) {
  const materials = new Map<string, MaterialNeed>();
  const missingRecipe: string[] = [];
  let expectedDemand = 0;
  let fulfilled = 0;
  let surplus = 0;
  let usedTrays = 0;
  let pendingTrays = 0;
  for (const product of day.products) {
    const trays = additionalTrays(day, product, selection);
    usedTrays += product.plan?.usedTrays ?? 0;
    pendingTrays += trays;
    if (product.forecastUnits !== null) {
      const outcome = batchOutcome(product, trays);
      expectedDemand += product.forecastUnits;
      fulfilled += product.forecastUnits - outcome.shortage;
      surplus += outcome.surplus;
    }
    if (!trays) continue;
    if (!product.materials.length) missingRecipe.push(product.name);
    addMaterialDemand(materials, product, trays);
  }
  const requirements = [...materials.values()];
  const shortages = requirements.filter(material => material.shortageGrams > 0);
  return {
    materials: requirements, shortages, hasShortage: shortages.length > 0 || missingRecipe.length > 0,
    missingRecipe,
    expectedDemand, fulfilled, surplus, usedTrays, pendingTrays,
    capacityExceeded: exceedsOven(day.trayCapacity, usedTrays, pendingTrays),
  };
}

type AlternativeProduct = {
  code: string;
  need: number;
  unitsPerTray: number;
  maxTrays: number;
  materials: ProductionProduct["materials"];
};

function alternativeProducts(day: ProductionDay) {
  return day.products.filter((product) => canEditPlan(product) && product.materials.length).flatMap((product) => {
    const need = productionNeed(product) ?? 0;
    if (!need) return [];
    const { code, unitsPerTray, materials } = product;
    return [{ code, need, unitsPerTray, materials, maxTrays: Math.min(maxDraftTrays(product), Math.ceil(need / unitsPerTray)) }];
  });
}

type Supplies = { stock: Map<string, number>; capacity: number };

function fitTrays(product: AlternativeProduct, { stock, capacity }: Supplies) {
  return product.materials.reduce((limit, material) =>
    Math.min(limit, Math.floor((stock.get(material.code) ?? 0) / material.gramsPerTray)),
  Math.min(product.maxTrays, capacity));
}

function takeSupplies({ stock, capacity }: Supplies, product: AlternativeProduct, trays: number): Supplies {
  const left = new Map(stock);
  for (const { code, gramsPerTray } of product.materials) left.set(code, (stock.get(code) ?? 0) - trays * gramsPerTray);
  return { stock: left, capacity: capacity - trays };
}

type Combination = { selection: TraySelection; fulfilled: number; surplus: number };

function addTrays({ selection, fulfilled, surplus }: Combination, { code, need, unitsPerTray }: AlternativeProduct, trays: number): Combination {
  const produced = trays * unitsPerTray;
  return {
    selection: { ...selection, [code]: trays },
    fulfilled: fulfilled + Math.min(produced, need), surplus: surplus + Math.max(0, produced - need),
  };
}

/** Meeting more demand always wins. Only between equals does less surplus decide. */
function isBetter(candidate: Combination, best: Combination) {
  return candidate.fulfilled > best.fulfilled || (candidate.fulfilled === best.fulfilled && candidate.surplus < best.surplus);
}

// Bounds the work for large catalogs. Beyond it the result is the best one found, not a proven optimum.
const maxSteps = 50_000;

/** Tries every number of trays for every product, the largest first, and skips what cannot win any more. */
function findBestCombination(products: AlternativeProduct[], supplies: Supplies, nothingMore: Combination) {
  const demandFrom = products.map((_product, index) => products.slice(index).reduce((sum, { need }) => sum + need, 0));
  let best = nothingMore;
  let steps = 0;

  function tryProduct(index: number, chosen: Combination, left: Supplies) {
    steps += 1;
    // Even if every product that is left met all its demand without any surplus, this branch could not beat the best one.
    if (!isBetter({ ...chosen, fulfilled: chosen.fulfilled + (demandFrom[index] ?? 0) }, best)) return;
    const product = products[index];
    if (!product) {
      best = chosen;
      return;
    }
    for (let trays = fitTrays(product, left); trays >= 0 && steps < maxSteps; trays -= 1) {
      tryProduct(index + 1, addTrays(chosen, product, trays), takeSupplies(left, product, trays));
    }
  }

  tryProduct(0, nothingMore, supplies);
  return { best, complete: steps < maxSteps };
}

/** The most demand that the oven and the materials of today can still meet, counted over all products together. */
export function recommendAlternative(day: ProductionDay) {
  if (day.closed) return null;
  const adjustable = day.products.filter(canEditPlan);
  if (!adjustable.length) return null;
  const selection: TraySelection = Object.fromEntries(adjustable.map(({ code }) => [code, 0]));
  const fixed = summarizePlan(day, selection);
  if (fixed.capacityExceeded || fixed.hasShortage) return null;

  const stock = new Map(day.products.flatMap(({ materials }) => materials.map(({ code, stockGrams }) => [code, stockGrams])));
  for (const { code, neededGrams } of fixed.materials) stock.set(code, (stock.get(code) ?? 0) - neededGrams);
  const capacity = day.trayCapacity === null ? Infinity : day.trayCapacity - fixed.usedTrays - fixed.pendingTrays;
  const { best, complete } = findBestCombination(alternativeProducts(day), { stock, capacity }, { selection, fulfilled: 0, surplus: 0 });
  return { selection: best.selection, complete, summary: summarizePlan(day, best.selection) };
}
