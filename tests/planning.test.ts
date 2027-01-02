import assert from "node:assert/strict";
import { test } from "node:test";
import { filledPortions, replaySales, restorePortions, type BreadLot } from "../shared/bread-stock";
import { estimateRecipeCostIdr } from "../shared/catalog";
import { isFreeDay, newHistoryRow, readHistory, recordedDays } from "../src/features/planning-flow/forecast/history-draft";
import { assessCorrection, canCorrect, correctionProblem, morningCounts } from "../src/features/planning-flow/operations/morning-draft";
import { assessStage, newStage } from "../src/features/planning-flow/production/stage-draft";
import { assessPlan, currentSelection, planBasis, recommendedTrays, startPlan } from "../src/features/planning-flow/planning/plan-draft";
import { forecastDemand } from "../shared/forecast";
import { MAX_RECORDED_UNIT_COUNT } from "../shared/counts";
import { compareOutcomes, type DayOutcome } from "../shared/reports";
import { morningCountLimits, stockoutAfterCount, unfitUnits } from "../shared/operations";
import {
  bakingTarget, batchChoices, batchOutcome, productionNeed, recommendAlternative, summarizePlan, traysLeft,
} from "../shared/planning";
import type { ProductionDay, ProductionProduct } from "../shared/production";

test("recipe estimates only use valid grams per tray", () => {
  const materials = [{ code: "ADONAN", name: "Adonan", stockGrams: 600, costPerKgIdr: 25_000 }];
  const estimate = (gramsPerTray: number) => estimateRecipeCostIdr([{ materialCode: "ADONAN", gramsPerTray }], materials);

  assert.equal(estimate(600), 15_000);
  assert.equal(estimate(MAX_RECORDED_UNIT_COUNT), 25_000_000);
  for (const grams of [0, -1, 600.5, MAX_RECORDED_UNIT_COUNT + 1, 1e100, Infinity, NaN]) {
    assert.equal(estimate(grams), null);
  }
});

const lot = (id: string, availableUnits: number): BreadLot =>
  ({ id, originDate: "2026-12-30", originAt: "2026-12-30T01:00:00Z", source: "production", availableUnits, unitCostIdr: null });

test("a correction only counts bread from lots that can still be chosen", () => {
  const shown = restorePortions([lot("A", 0), lot("B", 0)], [{ lotId: "A", units: 4 }]).filter(({ availableUnits }) => availableUnits > 0);
  assert.deepEqual(filledPortions(shown, new Map([["A", 2], ["B", 2]])), [{ lotId: "A", units: 2 }]);
  assert.deepEqual(filledPortions(shown, new Map([["A", 0]])), []);
});

test("sales take the oldest bread again, except where staff chose an origin that still holds enough", () => {
  const sales = [
    { id: "first", units: 5, portions: [{ lotId: "A", units: 5 }], originChosen: false },
    { id: "still possible", units: 4, portions: [{ lotId: "morning", units: 4 }], originChosen: true },
    { id: "chosen", units: 2, portions: [{ lotId: "B", units: 2 }], originChosen: true },
    { id: "chosen, but gone", units: 5, portions: [{ lotId: "morning", units: 5 }], originChosen: true },
  ];
  const { left, moved } = replaySales([lot("morning", 6), lot("A", 12), lot("B", 12)], sales);
  assert.deepEqual(moved, [
    { id: "first", portions: [{ lotId: "morning", units: 2 }, { lotId: "A", units: 3 }] },
    { id: "chosen, but gone", portions: [{ lotId: "A", units: 5 }] },
  ]);
  assert.deepEqual(left.map(({ availableUnits }) => availableUnits), [0, 4, 10]);
});

function product(code: string, unitsPerTray: number, forecastUnits: number, gramsPerTray: number): ProductionProduct {
  return {
    code, name: code, kind: "Manis", variety: "", photoIndex: 0, unitsPerTray, forecastUnits,
    openingUnits: 0, carriedOver: true, morningUnits: 0, morningConfirmed: true, producedUnits: 0,
    soldUnits: 0, availableUnits: 0, stockout: false, unmetUnits: null, planClosed: false,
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
  const [{ shortageGrams, uses }] = summarizePlan(day, { A: 1, B: 1 }).materials;
  assert.equal(shortageGrams, 400);
  assert.deepEqual(uses, [{ productName: "A", grams: 600 }, { productName: "B", grams: 400 }]);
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

test("a catalog too large to search completely still gets a plan that fits the oven and the materials", () => {
  const breads = Array.from({ length: 12 }, (_, index) => product(`R${index}`, 7 + (index % 5), 61 + index * 3, 310 + (index * 37) % 90));
  const day: ProductionDay = {
    businessDate: "2026-12-12", closed: false, trayCapacity: 40, stages: [],
    products: breads.map((bread) => ({ ...bread, materials: bread.materials.map((material) => ({ ...material, stockGrams: 11_000 })) })),
  };
  const alternative = recommendAlternative(day);
  assert.equal(alternative?.complete, false, "the page then says that a better plan may exist");
  assert.equal(alternative.summary.capacityExceeded, false);
  assert.equal(alternative.summary.hasShortage, false);
  assert.ok(alternative.summary.fulfilled > 0);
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
  const sellTo = (demandUnits: number, produced: number): DayOutcome => {
    const soldUnits = Math.min(produced, demandUnits);
    return { businessDate: "2026-12-08", soldUnits, demandUnits, incomplete: false, surplusUnits: produced - soldUnits, wasteUnits: 0 };
  };
  for (const baseline of [producedUnits.sma, producedUnits.lastProduction]) {
    assert.equal(compareOutcomes(sellTo(106, producedUnits.wma), sellTo(106, baseline)).better, true);
    assert.equal(compareOutcomes(sellTo(115, producedUnits.wma), sellTo(115, baseline)).service, "less");
  }
});

test("returning from inventory preserves only same-day choices and refreshes shortage warnings", () => {
  const bread = product("A", 12, 25, 600);
  const day = { businessDate: "2026-12-12", closed: false, trayCapacity: 3, stages: [], products: [bread] };
  const pending = { businessDate: day.businessDate, activeCode: "A", selection: { A: 3 }, basis: planBasis(day) };
  const smaller = { ...pending, selection: { A: 1 } };
  assert.deepEqual(startPlan(day, null, smaller).selection, { A: 1 });
  assert.deepEqual(startPlan({ ...day, businessDate: "2026-12-13" }, null, smaller).selection, { A: 3 }, "a new day starts with enough trays for the demand");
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

test("a plan changed on another page or device replaces the choice that was made before it", () => {
  const plan = { productCode: "A", plannedTrays: 7, usedTrays: 0, closed: false };
  const recorded = { ...product("A", 12, 83, 1), plan };
  const decided = { ...product("B", 12, 83, 1), plan: { ...plan, productCode: "B", plannedTrays: 2 } };
  const open = product("C", 12, 83, 1);
  const day = { businessDate: "2026-12-12", closed: false, trayCapacity: 40, stages: [], products: [recorded, decided, open] };
  const choices = { businessDate: day.businessDate, activeCode: "A", selection: { A: 7, B: 2, C: 9 }, basis: planBasis(day) };
  const later = { ...day, products: [
    { ...recorded, plan: { ...plan, usedTrays: 3 } }, { ...decided, plan: { ...decided.plan, plannedTrays: 0 } }, open,
  ] };
  assert.deepEqual(currentSelection(later, choices), { A: 4, B: 0, C: 9 });
  assert.deepEqual(startPlan(later, null, choices).selection, { A: 4, B: 0, C: 9 });
  assert.deepEqual(currentSelection({ ...later, businessDate: "2026-12-13" }, choices), { A: 4, B: 0, C: 7 });
});

test("a choice ends when the bread needs another amount, and outlives a sale or a delivery of materials", () => {
  const bread = { ...product("A", 12, 50, 1), availableUnits: 4 };
  const dayOf = (change: Partial<ProductionProduct>): ProductionDay =>
    ({ businessDate: "2026-12-12", closed: false, trayCapacity: 40, stages: [], products: [{ ...bread, ...change }] });
  const choices = { businessDate: "2026-12-12", activeCode: "A", selection: { A: 3 }, basis: planBasis(dayOf({})) };
  assert.deepEqual(currentSelection(dayOf({ soldUnits: 2, availableUnits: 2 }), choices), { A: 3 });
  assert.deepEqual(currentSelection(dayOf({ materials: bread.materials.map((material) => ({ ...material, stockGrams: 9000 })) }), choices), { A: 3 });
  assert.deepEqual(currentSelection(dayOf({ forecastUnits: 120 }), choices), { A: 10 });
  assert.deepEqual(currentSelection(dayOf({ availableUnits: 40 }), choices), { A: 1 });
});

test("only a finished search recommends trays, and never for a bread without a recipe", () => {
  const bread = product("A", 12, 25, 1);
  const best = { selection: { A: 3 }, complete: true, summary: summarizePlan({ businessDate: "2026-12-12", closed: false, trayCapacity: null, stages: [], products: [bread] }, { A: 3 }) };
  assert.equal(recommendedTrays(best, bread), 3);
  assert.deepEqual([recommendedTrays({ ...best, complete: false }, bread), recommendedTrays(best, { ...bread, materials: [] }), recommendedTrays(null, bread)], [undefined, undefined, undefined]);
});

test("saving names every lowered plan and every needed product left at 0 trays", () => {
  const changed = { ...product("A", 12, 83, 1), plan: { productCode: "A", plannedTrays: 7, usedTrays: 3, closed: false } };
  const day = { businessDate: "2026-12-12", closed: false, trayCapacity: 40, stages: [],
    products: [changed, product("B", 12, 9, 1), { ...product("C", 12, 9, 1), availableUnits: 9 }] };
  assert.deepEqual(assessPlan(day, { A: 2, B: 0, C: 0 }, null).changes,
    ["A dari 7 menjadi 5 loyang.", "B tidak dibuat, kurang 9 roti."]);
  assert.deepEqual(assessPlan(day, { A: 4, B: 1, C: 0 }, null).changes, []);
  // C needs nothing here, so its 0 is not sent. The server would store it if another device raised the forecast.
  assert.deepEqual(assessPlan(day, { A: 4, B: 0, C: 0 }, null).payload.selections.map(({ productCode }) => productCode), ["A", "B"]);
  assert.deepEqual(assessPlan(day, { A: 4, B: 0, C: 1 }, null).payload.selections.map(({ productCode }) => productCode), ["A", "B", "C"]);
});

test("baking nothing more fits an oven whose capacity was lowered during the day", () => {
  const bread = { ...product("A", 12, 200, 1), plan: { productCode: "A", plannedTrays: 9, usedTrays: 9, closed: false } };
  const day = { businessDate: "2026-12-12", closed: false, trayCapacity: 8, stages: [], products: [bread] };
  assert.equal(summarizePlan(day, { A: 0 }).capacityExceeded, false);
  assert.equal(summarizePlan(day, { A: 1 }).capacityExceeded, true);
  assert.deepEqual(recommendAlternative(day)?.selection, { A: 0 });
});

test("the kitchen target counts only trays that can still be baked", () => {
  const planned = (code: string, unitsPerTray: number, plannedTrays: number, usedTrays: number, producedUnits: number, closed = false) => ({
    ...product(code, unitsPerTray, 100, 1), producedUnits, plan: { productCode: code, plannedTrays, usedTrays, closed },
  });
  const day = {
    businessDate: "2026-12-12", closed: false, trayCapacity: 40, stages: [],
    products: [planned("A", 12, 7, 4, 47), planned("B", 10, 5, 2, 20, true), planned("C", 12, 0, 0, 0), product("D", 12, 50, 1)],
  };
  assert.deepEqual(day.products.map((bread) => traysLeft(day, bread)), [3, 0, 0, 0]);
  assert.deepEqual(bakingTarget(day), { plannedUnits: 134, producedUnits: 67, traysLeft: 3, unitsLeft: 36 });
  assert.deepEqual(bakingTarget({ ...day, closed: true }), { plannedUnits: 134, producedUnits: 67, traysLeft: 0, unitsLeft: 0 });
});

test("only stored bread that fails the morning check is waste", () => {
  assert.equal(unfitUnits({ openingUnits: 5, carriedOver: true }, 3), 2);
  assert.equal(unfitUnits({ openingUnits: 40, carriedOver: false }, 4), 0);
});

test("a corrected morning count covers what was sold, and says what it does to a stock-out", () => {
  const morning = { openingUnits: 12, morningUnits: 10, producedUnits: 24, soldUnits: 30, stockout: false, unmetUnits: null };
  assert.deepEqual(morningCountLimits(morning), { min: 6, max: 12 });
  assert.deepEqual(morningCountLimits({ ...morning, soldUnits: 5 }), { min: 0, max: 12 });
  assert.deepEqual([12, 8, 6].map((units) => stockoutAfterCount(morning, units)), ["cleared", "kept", "noted"]);
  assert.deepEqual([0, 1, 9].map((unmetUnits) => stockoutAfterCount({ ...morning, unmetUnits }, 12)), ["cleared", "kept", "kept"], "typed buyers stay");
  assert.equal(stockoutAfterCount({ ...morning, stockout: true, unmetUnits: 3 }, 6), "kept", "the answer of the staff is not asked again");
  assert.equal(stockoutAfterCount({ ...morning, producedUnits: 0, soldUnits: 0 }, 0), "kept", "nobody looked for bread that was never there");
});

test("a correction shows at once in the morning list, while a number that is still being typed stays", () => {
  const confirmed = { ...product("A", 12, 83, 1), openingUnits: 12, morningUnits: 10 };
  const added = { ...product("B", 12, 83, 1), openingUnits: 5, morningConfirmed: false };
  const day = { businessDate: "2026-12-31", closed: false, products: [confirmed, added] };
  assert.deepEqual(morningCounts(day, {}), { A: "10", B: "5" });
  assert.deepEqual(morningCounts(day, { A: "3", B: "" }), { A: "10", B: "" });
});

test("a correction is offered while another number is possible, and tells what it leads to", () => {
  const morning = { ...product("A", 12, 83, 1), openingUnits: 12, morningUnits: 10, producedUnits: 24, soldUnits: 30, availableUnits: 4 };
  const day = { businessDate: "2026-12-31", closed: false, products: [morning] };
  const soldOut = { ...morning, morningUnits: 12, producedUnits: 0, soldUnits: 12, availableUnits: 0 };
  assert.deepEqual([morning, { ...morning, morningConfirmed: false }, soldOut].map((bread) => canCorrect(day, bread)), [true, false, false]);
  assert.equal(canCorrect({ ...day, closed: true }, morning), false);

  assert.match(correctionProblem(morning, "5"), /Minimal 6/);
  assert.match(correctionProblem(morning, "10"), /sama/);
  assert.deepEqual(["", "5", "10"].map((quantity) => assessCorrection(morning, quantity)), [null, null, null]);
  assert.deepEqual(assessCorrection(morning, "6"), { units: 6, availableUnits: 0, wasteUnits: 6, stockout: "noted" });
  assert.deepEqual(assessCorrection(morning, "12"), { units: 12, availableUnits: 6, wasteUnits: 0, stockout: "cleared" });
});

test("a chosen number of trays reports its own shortage or surplus, also past the forecast", () => {
  const bread = { ...product("A", 12, 83, 1), availableUnits: 4 };
  assert.deepEqual([0, 3, 9].map((trays) => {
    const { produced, shortage, surplus } = batchOutcome(bread, trays);
    return [produced, shortage, surplus];
  }), [[0, 79, 0], [36, 43, 0], [108, 0, 29]]);
  const soldOut = { ...bread, soldUnits: 88, availableUnits: 0 };
  assert.deepEqual(batchChoices(soldOut).map(({ trays }) => trays), [0]);
  assert.equal(batchOutcome(soldOut, 2).surplus, 24);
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
  assert.equal(assessStage(bread, 2, draft).missingSetup, false);
  bread.materials[1].costPerKgIdr = null;
  assert.equal(assessStage(bread, 2, draft).payload, null);
  assert.equal(assessStage({ ...bread, materials: [] }, 2, draft).payload, null);
});

test("production tells a missing setup apart from fields the staff can still fill in", () => {
  const bread = product("A", 12, 25, 100);
  const draft = { ...newStage(), units: "12" };
  const empty = assessStage(bread, 2, { ...draft, editedGrams: { ADONAN: "0" } });
  assert.deepEqual([empty.usesNothing, empty.missingSetup, empty.payload], [true, false, null]);
  assert.equal(assessStage(bread, 2, draft).usesNothing, false);
  assert.equal(assessStage({ ...bread, materials: [] }, 2, draft).missingSetup, true);
  bread.materials[0].costPerKgIdr = null;
  assert.equal(assessStage(bread, 2, draft).missingSetup, true);
});

test("a day that one history row has taken is no longer free for the others", () => {
  const rows = ["2026-12-26", "", "2026-12-20"].map((date, id) => ({ id, date }));
  assert.deepEqual(rows.map(({ id }) => isFreeDay("2026-12-26", rows, id)), [true, false, false]);
  assert.equal(isFreeDay("2026-12-21", rows, 1), true);
});

test("history keeps an unknown shortfall apart from a known zero", () => {
  const fields = new FormData();
  for (const [name, value] of [
    ["sold-1", "40"], ["stockout-1", "on"], ["unmet-1", ""],
    ["sold-2", "38"], ["stockout-2", "on"], ["unmet-2", "0"],
    ["sold-3", "0"],
  ]) fields.set(name, value);
  const rows = ["2026-12-01", "2026-12-02", "2026-12-03"].map((date, index) => ({ id: index + 1, date }));
  assert.deepEqual(readHistory(fields, rows), [
    { businessDate: "2026-12-01", soldUnits: 40, stockout: true, unmetUnits: null },
    { businessDate: "2026-12-02", soldUnits: 38, stockout: true, unmetUnits: 0 },
    { businessDate: "2026-12-03", soldUnits: 0, stockout: false, unmetUnits: null },
  ]);
});

test("a history row that is taken out leaves the days around it alone, and a new one starts empty", () => {
  const rows = [1, 2, 3].map((id) => ({ id, date: `2026-12-0${id}` }));
  const fields = new FormData();
  for (const { id } of rows) fields.set(`sold-${id}`, String(id * 10));
  const left = rows.filter(({ id }) => id !== 2);
  assert.deepEqual(readHistory(fields, left).map(({ businessDate, soldUnits }) => [businessDate, soldUnits]), [["2026-12-01", 10], ["2026-12-03", 30]]);
  assert.deepEqual(newHistoryRow(left, []), { id: 4, date: "" }, "nothing is suggested when older days may have a record");
});

test("the dates of old sales fill themselves in from the newest free day backwards", () => {
  const today = "2026-12-31";
  const first = newHistoryRow([], [today]);
  assert.deepEqual(first, { id: 1, date: "2026-12-30" });
  assert.deepEqual(newHistoryRow([first], [today]), { id: 2, date: "2026-12-29" });
  assert.equal(newHistoryRow([{ id: 1, date: "2026-12-20" }, { id: 2, date: "" }], [today]).date, "2026-12-19", "a shop that was closed goes on from its own date");
  const record = (businessDate: string) => ({ businessDate, soldUnits: 1, stockout: false, unmetUnits: null });
  const recorded = ["2026-12-28", "2026-12-30"].map(record);
  assert.equal(newHistoryRow([], recordedDays({ history: recorded, firstDay: today })).date, "2026-12-27", "recorded days are not offered again");
  assert.deepEqual(recordedDays({ history: Array.from({ length: 7 }, (_, index) => record(`2026-12-2${index}`)), firstDay: today }), []);
  assert.equal(newHistoryRow([], ["2000-01-01"]).date, "");
});
