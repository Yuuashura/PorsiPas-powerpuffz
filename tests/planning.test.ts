import assert from "node:assert/strict";
import { test } from "node:test";
import { estimateRecipeCostIdr } from "../shared/catalog";
import { assessStage, newStage } from "../src/features/planning-flow/production/stage-draft";
import { assessPlan, startPlan } from "../src/features/planning-flow/planning/plan-draft";
import { forecastDemand } from "../shared/forecast";
import { MAX_OPERATION_UNITS } from "../shared/operations";
import { batchChoices, productionNeed, recommendAlternative, summarizePlan } from "../shared/planning";
import type { ProductionDay, ProductionProduct } from "../shared/production";

test("recipe estimates only use valid grams per tray", () => {
  const materials = [{ code: "ADONAN", name: "Adonan", stockGrams: 600, costPerKgIdr: 25_000 }];
  const estimate = (gramsPerTray: number) => estimateRecipeCostIdr([{ materialCode: "ADONAN", gramsPerTray }], materials);

  assert.equal(estimate(600), 15_000);
  assert.equal(estimate(MAX_OPERATION_UNITS), 25_000_000);
  for (const grams of [0, -1, 600.5, MAX_OPERATION_UNITS + 1, 1e100, Infinity, NaN]) {
    assert.equal(estimate(grams), null);
  }
});

function product(code: string, unitsPerTray: number, forecastUnits: number, gramsPerTray: number): ProductionProduct {
  return {
    code, name: code, kind: "Manis", variety: "", photoIndex: 0, unitsPerTray, forecastUnits,
    openingUnits: 0, morningUnits: 0, morningConfirmed: true, producedUnits: 0,
    soldUnits: 0, availableUnits: 0, stockout: false, unmetUnits: null,
    plan: null, materials: [{ code: "ADONAN", name: "Adonan", gramsPerTray, stockGrams: 600, costPerKgIdr: 1000 }],
  };
}

test("adjacent batch choices use sold and sellable units without counting them twice", () => {
  const bread = { ...product("Cokelat", 12, 83, 600), availableUnits: 8 };
  const afterSale = { ...bread, availableUnits: 5, soldUnits: 3 };
  assert.equal(productionNeed(afterSale), 75);
  assert.deepEqual(batchChoices(bread), [
    { trays: 6, produced: 72, available: 80, shortage: 3, surplus: 0 },
    { trays: 7, produced: 84, available: 92, shortage: 0, surplus: 9 },
  ]);
  assert.deepEqual(batchChoices(afterSale).map(({ shortage, surplus }) => [shortage, surplus]), [[3, 0], [0, 9]]);
  assert.equal(batchChoices({ ...bread, forecastUnits: 80 }).length, 1);
  assert.equal(batchChoices({ ...bread, forecastUnits: 8 })[0].trays, 0);
  assert.equal(batchChoices({ ...bread, forecastUnits: null }).length, 0);
});

test("shared materials maximize demand fulfilled before comparing surplus", () => {
  const day: ProductionDay = {
    businessDate: "2026-12-12", closed: false, trayCapacity: 2, stages: [],
    products: [product("A", 12, 13, 600), product("B", 12, 12, 400), product("C", 8, 7, 200)],
  };
  assert.deepEqual(summarizePlan(day, { A: 1, B: 1 }).materials.map(({ shortageGrams }) => shortageGrams), [400]);
  const alternative = recommendAlternative(day);
  assert.equal(alternative?.complete, true);
  assert.deepEqual(alternative.selection, { A: 0, B: 1, C: 1 });
  assert.equal(alternative.summary.fulfilled, 19);
  assert.equal(alternative.summary.surplus, 1);

  const tied = recommendAlternative({
    ...day, trayCapacity: 1, products: [product("A", 12, 1, 600), product("B", 2, 1, 400)],
  });
  assert.deepEqual(tied?.selection, { A: 0, B: 1 });
  assert.equal(tied.summary.surplus, 1);
});

test("simulation compares surplus and fulfillment independently against SMA and last production", () => {
  const records = [170, 160, 84, 84, 84, 84, 110].map((soldUnits, index) => ({
    businessDate: `2026-12-0${index + 1}`, soldUnits, stockout: false, unmetUnits: null,
  }));
  const { wma, sma } = forecastDemand(records, null);
  assert.ok(wma !== null && sma !== null);
  const plan = (estimate: number) => batchChoices(product("A", 12, Math.round(estimate), 1)).at(-1)?.produced ?? 0;
  const producedUnits = { wma: plan(wma), sma: plan(sma), lastProduction: 120 };
  assert.deepEqual(producedUnits, { wma: 108, sma: 120, lastProduction: 120 });
  const evaluate = (produced: number, demand: number) => ({
    surplus: Math.max(0, produced - demand),
    fulfillment: Math.min(produced, demand) / demand,
  });
  for (const baseline of [producedUnits.sma, producedUnits.lastProduction]) {
    const result = evaluate(producedUnits.wma, 106);
    const comparison = evaluate(baseline, 106);
    assert.ok(result.surplus < comparison.surplus && result.fulfillment >= comparison.fulfillment);
    assert.ok(evaluate(producedUnits.wma, 115).fulfillment < evaluate(baseline, 115).fulfillment);
  }
});

test("returning from inventory preserves only same-day choices and refreshes shortage warnings", () => {
  const bread = product("A", 12, 25, 600);
  const day = { businessDate: "2026-12-12", closed: false, trayCapacity: 3, stages: [], products: [bread] };
  const pending = { businessDate: day.businessDate, activeCode: "A", selection: { A: 3 } };
  assert.deepEqual(startPlan(day, null, pending).selection, { A: 3 });
  assert.deepEqual(startPlan({ ...day, businessDate: "2026-12-13" }, null, pending).selection, { A: 2 });
  const { warning, ready } = assessPlan(day, pending.selection, null);
  assert.ok(warning);
  assert.equal(ready, false);
  assert.equal(assessPlan(day, pending.selection, warning).ready, true);
  bread.materials[0].stockGrams = 700;
  assert.equal(assessPlan(day, pending.selection, warning).ready, false);
  bread.materials[0].stockGrams = 1800;
  const refreshed = assessPlan(day, pending.selection, warning);
  assert.equal(refreshed.warning, null);
  assert.equal(refreshed.ready, true);
  assert.equal(refreshed.payload.acknowledgeShortage, false);
});

test("oven limit includes used trays and cannot be bypassed by accepting a shortage", () => {
  const bread = product("A", 12, 25, 600);
  bread.plan = { productCode: "A", plannedTrays: 3, usedTrays: 1, closed: false };
  const day = { businessDate: "2026-12-12", closed: false, trayCapacity: 3, stages: [], products: [bread] };
  const { selection } = startPlan(day, null, null);
  assert.deepEqual(selection, { A: 2 });
  assert.deepEqual(assessPlan(day, selection, null).payload.selections,
    [{ productCode: "A", trays: 2, previousTrays: 3, usedTrays: 1 }]);
  const { warning } = assessPlan(day, { A: 3 }, null);
  assert.equal(assessPlan(day, { A: 3 }, warning).ready, false);
});

test("production distinguishes zero output from blank inputs and recalculates only unedited grams", () => {
  const bread = product("A", 12, 25, 100);
  bread.materials.push({ code: "ISI", name: "Isi", gramsPerTray: 20, stockGrams: 80, costPerKgIdr: 5000 });
  const draft = newStage();
  assert.equal(assessStage(bread, 2, draft).payload, null);
  draft.units = "0";
  draft.editedGrams = { ADONAN: "90" };
  assert.equal(assessStage(bread, 2, draft).payload?.units, 0);
  draft.trays = "2";
  const result = assessStage(bread, 2, draft);
  assert.deepEqual(result.payload?.usage, { ADONAN: 90, ISI: 40 });
  assert.equal(result.costIdr, 290);
  assert.equal(assessStage(bread, 1, draft).payload, null);
  assert.equal(assessStage(bread, 2, { ...draft, units: "25" }).payload, null);
  for (const grams of ["", "601", "-1", "1.5"]) {
    assert.equal(assessStage(bread, 2, { ...draft, editedGrams: { ADONAN: grams } }).payload, null);
  }
  bread.materials[1].costPerKgIdr = null;
  assert.equal(assessStage(bread, 2, draft).payload, null);
  assert.equal(assessStage({ ...bread, materials: [] }, 2, draft).payload, null);
});
