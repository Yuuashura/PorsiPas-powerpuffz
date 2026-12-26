import assert from "node:assert/strict";
import { test } from "node:test";
import { estimateRecipeCostIdr } from "../shared/catalog";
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
