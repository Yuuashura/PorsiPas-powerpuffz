import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { Pool } from "pg";
import type { SaleSources } from "../shared/bread-stock";
import { emptyAllocation, type Allocation, type ClosingData } from "../shared/closing";
import type { DashboardData } from "../shared/dashboard";
import type { ForecastDay } from "../shared/forecast";
import { dayAfter, type OperationDay } from "../shared/operations";
import type { ProductionDay } from "../shared/production";
import { dailyWaste, type ReportData } from "../shared/reports";
import { nextDailyAction } from "../src/features/planning-flow/next-action";
import { bread, cheese, expectStatus, planningBakery, withBakery, type Api } from "./harness";

async function openDay(api: Api, fit: Record<string, number> = {}) {
  const { businessDate, products } = await api.get<OperationDay>("/operation-days/current");
  const path = `/operation-days/${businessDate}`;
  const counts = products.map(({ code, openingUnits }) => ({ productCode: code, units: fit[code] ?? openingUnits }));
  await expectStatus(api, `${path}/morning`, 200, { counts });
  return { businessDate, path, counts };
}

async function chocolate(api: Api) {
  const day = await api.get<OperationDay>("/operation-days/current");
  const product = day.products.find(({ code }) => code === bread);
  assert.ok(product);
  return product;
}

async function bake(api: Api, path: string, trays: number, previousTrays: number | null, usedTrays: number) {
  await expectStatus(api, `${path}/production-draft`, 200, {
    selections: [{ productCode: bread, trays, previousTrays, usedTrays }], acknowledgeShortage: false,
  });
  const stage = { id: randomUUID(), productCode: bread, trays, units: trays * 12, usage: { ADONAN: trays * 600, COKELAT: trays * 120 } };
  await expectStatus(api, `${path}/production-stage`, 200, stage);
  return stage;
}

const sale = (units: number, productCode = bread) => ({ id: randomUUID(), productCode, units });

async function closeDay(api: Api, businessDate: string, choices: Record<string, Partial<Allocation>>) {
  await expectStatus(api, `/closing/${businessDate}`, 200, {
    selections: Object.entries(choices).map(([productCode, allocation]) =>
      ({ productCode, targetCode: null, allocation: { ...emptyAllocation(), ...allocation } })),
  });
}

async function report(api: Api, businessDate: string) {
  const { report: saved } = await api.get<ReportData>(`/reports/${businessDate}`);
  assert.ok(saved);
  return saved;
}

test("0 trays is a saved decision, and trays can still be added after the plan is used up", () => withBakery(async ({ api }) => {
  const { path } = await openDay(api);
  assert.equal(nextDailyAction(await api.get<DashboardData>("/dashboard")).path, "/rencana-produksi");
  const nothing = { acknowledgeShortage: false, selections: [bread, cheese].map((productCode) =>
    ({ productCode, trays: 0, previousTrays: null, usedTrays: 0 })) };
  await expectStatus(api, `${path}/production-draft`, 200, nothing);
  await expectStatus(api, `${path}/production-draft`, 200, nothing);
  assert.equal(nextDailyAction(await api.get<DashboardData>("/dashboard")).path, "/penjualan");
  const planned = (await api.get<ProductionDay>("/production")).products.map(({ plan }) => plan?.plannedTrays);
  assert.deepEqual(planned, [0, 0]);

  await bake(api, path, 7, 0, 0);
  await expectStatus(api, `${path}/sales`, 200, sale(88));
  await bake(api, path, 2, 7, 7);
  const product = (await api.get<ProductionDay>("/production")).products.find(({ code }) => code === bread);
  assert.deepEqual([product?.plan?.plannedTrays, product?.plan?.usedTrays, product?.availableUnits], [9, 9, 24]);
  await expectStatus(api, `${path}/production-draft`, 409, {
    selections: [{ productCode: bread, trays: 4, previousTrays: 9, usedTrays: 9 }], acknowledgeShortage: false,
  });
}, true));

test("a deleted sale returns its bread to the same lots and cannot come back", () => withBakery(async ({ api }) => {
  const { businessDate, path } = await openDay(api);
  const stage = await bake(api, path, 1, null, 0);
  const sources = () => api.get<SaleSources>(`${path}/sale-sources/${bread}`);
  const before = await sources();
  const wrong = sale(16);
  await expectStatus(api, `${path}/sales`, 200, wrong);
  await expectStatus(api, `${path}/stockout`, 200, { productCode: bread, unmetUnits: 3 });

  const responses = await Promise.all([1, 2].map(() => expectStatus(api, `${path}/sales/${wrong.id}`, 200, {}, "DELETE")));
  const cleared = await Promise.all(responses.map((response) => response.json()));
  assert.deepEqual(cleared.map(({ stockoutCleared }) => stockoutCleared).sort(), [false, true]);
  assert.deepEqual(await sources(), before);
  const { soldUnits, availableUnits, stockout, unmetUnits } = await chocolate(api);
  assert.deepEqual({ soldUnits, availableUnits, stockout, unmetUnits }, { soldUnits: 0, availableUnits: 16, stockout: false, unmetUnits: null });

  await expectStatus(api, `${path}/sales`, 409, wrong);
  await expectStatus(api, `${path}/sales/${randomUUID()}`, 404, {}, "DELETE");
  await expectStatus(api, `${path}/sales/bukan-id`, 400, {}, "DELETE");
  const right = sale(6);
  await expectStatus(api, `${path}/sales`, 200, right);
  assert.deepEqual((await sources()).sales.map(({ id, portions }) => [id, portions]),
    [[right.id, [{ lotId: stage.id, units: 2 }, { lotId: "opening", units: 4 }].sort((a, b) => a.lotId.localeCompare(b.lotId))]]);

  await closeDay(api, businessDate, { [bread]: { stored: 10 }, [cheese]: { stored: 8 } });
  await expectStatus(api, `${path}/sales/${right.id}`, 409, {}, "DELETE");
  await expectStatus(api, `${path}/sales/${wrong.id}`, 200, {}, "DELETE");
  await expectStatus(api, `${path}/next`, 200, { nextDate: dayAfter(businessDate) });
  const forecast = (await api.get<ForecastDay>("/forecast")).products.find(({ code }) => code === bread);
  assert.deepEqual(forecast?.history.at(-1), { businessDate, soldUnits: 6, stockout: false, unmetUnits: null, demandUnits: 6, incomplete: false, weight: 7 });
}, true));

test("deleting a sale keeps a stock-out that was noted before it", () => withBakery(async ({ api }) => {
  const { path } = await openDay(api);
  await expectStatus(api, `${path}/sales`, 200, sale(4));
  await expectStatus(api, `${path}/stockout`, 200, { productCode: bread, unmetUnits: 2 });
  await bake(api, path, 1, null, 0);
  const later = sale(12);
  await expectStatus(api, `${path}/sales`, 200, later);
  await expectStatus(api, `${path}/stockout`, 200, { productCode: bread, unmetUnits: 1 });
  const response = await expectStatus(api, `${path}/sales/${later.id}`, 200, {}, "DELETE");
  assert.deepEqual(await response.json(), { stockoutCleared: false });
  const { soldUnits, availableUnits, stockout, unmetUnits } = await chocolate(api);
  assert.deepEqual({ soldUnits, availableUnits, stockout, unmetUnits }, { soldUnits: 4, availableUnits: 12, stockout: true, unmetUnits: 1 });
}, true));

test("selling out again makes the missing demand unknown until someone answers again", () => withBakery(async ({ api }) => {
  const { path } = await openDay(api);
  await expectStatus(api, `${path}/sales`, 200, { id: randomUUID(), productCode: bread, units: 4 });
  await expectStatus(api, `${path}/stockout`, 200, { productCode: bread, unmetUnits: 0 });
  await bake(api, path, 1, null, 0);
  await expectStatus(api, `${path}/sales`, 200, { id: randomUUID(), productCode: bread, units: 5 });
  assert.deepEqual([(await chocolate(api)).stockout, (await chocolate(api)).unmetUnits], [true, 0], "bread is left, so the answer still stands");
  await expectStatus(api, `${path}/sales`, 200, { id: randomUUID(), productCode: bread, units: 7 });
  assert.equal((await chocolate(api)).unmetUnits, null);
}, true));

test("a sale recorded before the upgrade shares its time with the stock-out it caused", () => withBakery(async ({ api, pool }) => {
  const { path } = await openDay(api);
  const last = sale(4);
  await expectStatus(api, `${path}/sales`, 200, last);
  await pool.query("UPDATE sale_entries SET recorded_at = r.stockout_at FROM daily_product_results r WHERE r.product_code = sale_entries.product_code AND r.stockout_at IS NOT NULL");
  const response = await expectStatus(api, `${path}/sales/${last.id}`, 200, {}, "DELETE");
  assert.deepEqual(await response.json(), { stockoutCleared: true });
  assert.equal((await chocolate(api)).stockout, false);
}, true));

test("every sale of the day can still be corrected, however many follow it", () => withBakery(async ({ api }) => {
  const { path } = await openDay(api);
  await bake(api, path, 3, null, 0);
  const sales = Array.from({ length: 31 }, () => sale(1));
  for (const entry of sales) await expectStatus(api, `${path}/sales`, 200, entry);
  const { sales: listed } = await api.get<SaleSources>(`${path}/sale-sources/${bread}`);
  assert.deepEqual(listed.map(({ id }) => id), sales.map(({ id }) => id).reverse());
}, true));

test("a sale cannot be deleted from another bakery, and closing never mixes with a deletion", () => withBakery(async ({ api, pool }) => {
  const { businessDate, path } = await openDay(api);
  const entry = sale(3);
  await expectStatus(api, `${path}/sales`, 200, entry);
  await pool.query("INSERT INTO production_days (bakery_id, business_date) VALUES ('dapur-unyil', $1)", [businessDate]);
  await pool.query("UPDATE workspace_accounts SET bakery_id = 'dapur-unyil'");
  await pool.query("UPDATE workspace_sessions SET bakery_id = 'dapur-unyil'");
  await pool.query("UPDATE bakeries SET operation_mode = 'planning' WHERE id = 'dapur-unyil'");
  await expectStatus(api, `${path}/sales/${entry.id}`, 404, {}, "DELETE");
  await pool.query("UPDATE workspace_accounts SET bakery_id = $1", [planningBakery]);
  await pool.query("UPDATE workspace_sessions SET bakery_id = $1", [planningBakery]);

  const [closing, deletion] = await Promise.all([
    api.request(`/closing/${businessDate}`, { selections: [
      { productCode: bread, targetCode: null, allocation: { ...emptyAllocation(), stored: 1 } },
      { productCode: cheese, targetCode: null, allocation: { ...emptyAllocation(), stored: 8 } },
    ] }),
    api.request(`${path}/sales/${entry.id}`, {}, "DELETE"),
  ]);
  const day = await api.get<ClosingData>("/closing");
  assert.equal([closing.ok, deletion.ok].filter(Boolean).length, 1);
  assert.equal(day.closed, closing.ok);
  assert.equal(day.items[0].soldUnits, closing.ok ? 3 : 0);
}, true));

async function storeTwoLots(api: Api) {
  const { businessDate, path } = await openDay(api);
  const { id } = await bake(api, path, 1, null, 0);
  await closeDay(api, businessDate, { [bread]: { stored: 15, discarded: 1 }, [cheese]: { stored: 8 } });
  await expectStatus(api, `${path}/next`, 200, { nextDate: dayAfter(businessDate) });
  return { yesterday: businessDate, bakedLot: id };
}

/** The lots that still hold bread, the oldest first. */
async function lotBalances(pool: Pool, date: string) {
  const { rows } = await pool.query(
    `SELECT id, origin_date::text AS baked, available_units AS units FROM bread_lots
     WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3 AND available_units > 0
     ORDER BY origin_date, origin_at, id`, [planningBakery, date, bread]);
  return rows;
}

test("bread unfit in the morning is waste at the cost of the oldest lots, once", () => withBakery(async ({ api, pool }) => {
  const { yesterday, bakedLot } = await storeTwoLots(api);
  assert.deepEqual((await api.get<ClosingData>("/closing")).items.map(({ morningWasteUnits, morningWasteCostIdr }) =>
    [morningWasteUnits, morningWasteCostIdr]), [[0, 0], [0, 0]], "nothing is waste before the morning check");
  const wasteBefore = dailyWaste(await report(api, yesterday));
  assert.deepEqual(wasteBefore, { morning: { units: 0, costIdr: 0 }, closing: { units: 1, costIdr: 1792 }, units: 1, costIdr: 1792 });

  // 3 of the opening bread and 12 baked yesterday were stored. The 5 unfit ones are the 3 older and 2 newer.
  const { businessDate, path, counts } = await openDay(api, { [bread]: 10 });
  await expectStatus(api, `${path}/morning`, 200, { counts });
  await expectStatus(api, `${path}/morning`, 409, { counts: counts.map((count) => ({ ...count, units: 0 })) });
  assert.deepEqual(await lotBalances(pool, businessDate), [{ id: bakedLot, baked: yesterday, units: 10 }]);
  const morningCost = 3 * 1792 + 2 * 2000;
  const { morningWaste } = Object.fromEntries((await api.get<ClosingData>("/closing")).items
    .filter(({ product }) => product.code === bread)
    .map((item) => ["morningWaste", [item.morningWasteUnits, item.morningWasteCostIdr]]));
  assert.deepEqual(morningWaste, [5, morningCost]);
  assert.equal(dailyWaste(await report(api, businessDate)).costIdr, morningCost);

  await closeDay(api, businessDate, { [bread]: { stored: 7, discarded: 3 }, [cheese]: { stored: 8 } });
  const closed = await report(api, businessDate);
  assert.equal(closed.day.wasteCostIdr, 3 * 2000);
  assert.deepEqual(dailyWaste(closed), {
    morning: { units: 5, costIdr: morningCost }, closing: { units: 3, costIdr: 3 * 2000 }, units: 8, costIdr: morningCost + 3 * 2000,
  });
  assert.deepEqual(closed.outcomes, { stored: 15, processed: 0, redirected: 0, discarded: 3 });
  assert.deepEqual(dailyWaste(await report(api, yesterday)), wasteBefore);
}, true));

type Count = { from: number; to: number; code?: string };

const recount = (api: Api, path: string, { from, to, code = bread }: Count, status = 200) =>
  expectStatus(api, `${path}/morning/${code}`, status, { expectedUnits: from, units: to }, "PUT");

test("a corrected morning count leaves the stock and waste of a count that was right the first time", () => withBakery(async ({ api, pool }) => {
  const { yesterday, bakedLot } = await storeTwoLots(api);
  // 3 of the opening bread and 12 baked yesterday were stored.
  const { businessDate, path } = await openDay(api, { [bread]: 10 });
  async function counted() {
    const item = (await api.get<ClosingData>("/closing")).items.find(({ product }) => product.code === bread);
    return { waste: [item?.morningWasteUnits, item?.morningWasteCostIdr], stock: item?.remainingUnits, lots: await lotBalances(pool, businessDate) };
  }
  const opening = { id: "opening", baked: yesterday };
  const baked = { id: bakedLot, baked: yesterday };
  await recount(api, path, { from: 10, to: 13 });
  assert.deepEqual(await counted(), { waste: [2, 2 * 1792], stock: 13, lots: [{ ...opening, units: 1 }, { ...baked, units: 12 }] });
  await recount(api, path, { from: 13, to: 8 });
  await recount(api, path, { from: 13, to: 8 });
  assert.deepEqual(await counted(), { waste: [7, 3 * 1792 + 4 * 2000], stock: 8, lots: [{ ...baked, units: 8 }] });
  await recount(api, path, { from: 8, to: 15 });
  assert.deepEqual(await counted(), { waste: [0, 0], stock: 15, lots: [{ ...opening, units: 3 }, { ...baked, units: 12 }] });

  await recount(api, path, { from: 15, to: 14 });
  await closeDay(api, businessDate, { [bread]: { stored: 14 }, [cheese]: { stored: 8 } });
  await recount(api, path, { from: 14, to: 15 }, 409);
  assert.deepEqual(dailyWaste(await report(api, businessDate)).morning, { units: 1, costIdr: 1792 });
}, true));

test("sales follow a corrected morning count, and the way back leads to the same lots", () => withBakery(async ({ api, pool }) => {
  const { businessDate, path } = await openDay(api);
  const { id: bakedLot } = await bake(api, path, 1, null, 0);
  const [first, second] = [sale(3), sale(5)];
  for (const entry of [first, second]) await expectStatus(api, `${path}/sales`, 200, entry);
  async function origins() {
    const { sales } = await api.get<SaleSources>(`${path}/sale-sources/${bread}`);
    const units = (sold: typeof first, lotId: string) => sales.find(({ id }) => id === sold.id)?.portions.find((portion) => portion.lotId === lotId)?.units ?? 0;
    return [first, second].map((entry) => [units(entry, "opening"), units(entry, bakedLot)]);
  }
  const left = async () => (await lotBalances(pool, businessDate)).map(({ id, units }) => [id, units]);
  assert.deepEqual(await origins(), [[3, 0], [1, 4]]);

  await recount(api, path, { from: 4, to: 3 });
  assert.deepEqual([await origins(), await left()], [[[3, 0], [0, 5]], [[bakedLot, 7]]]);
  await recount(api, path, { from: 3, to: 0 });
  assert.deepEqual([await origins(), await left()], [[[0, 3], [0, 5]], [[bakedLot, 4]]]);
  await recount(api, path, { from: 0, to: 4 });
  assert.deepEqual([await origins(), await left()], [[[3, 0], [1, 4]], [[bakedLot, 8]]], "as if 4 had been counted at once");

  await expectStatus(api, `${path}/sale-sources/${bread}/${first.id}`, 200, { portions: [{ lotId: bakedLot, units: 3 }] }, "PUT");
  await recount(api, path, { from: 4, to: 3 });
  assert.deepEqual(await origins(), [[0, 3], [3, 2]], "staff know where the first one came from");
  await recount(api, path, { from: 3, to: 4 });

  await expectStatus(api, `${path}/sales`, 200, sale(7));
  const refused = await recount(api, path, { from: 4, to: 2 }, 409);
  assert.match((await refused.json()).message, /minimal 3/i);
  assert.equal((await chocolate(api)).availableUnits, 1);
  await closeDay(api, businessDate, { [bread]: { stored: 1 }, [cheese]: { stored: 8 } });
}, true));

test("more morning bread takes back a stock-out, less can reveal one, and buyers that staff noted stay", () => withBakery(async ({ api }) => {
  const { path } = await openDay(api, { [bread]: 2 });
  await expectStatus(api, `${path}/sales`, 200, sale(2));
  async function after(from: number, to: number) {
    await recount(api, path, { from, to });
    const { availableUnits, stockout, unmetUnits } = await chocolate(api);
    return [availableUnits, stockout, unmetUnits];
  }
  assert.deepEqual([await after(2, 4), await after(4, 3), await after(3, 2)], [[2, false, null], [1, false, null], [0, true, null]]);
  await expectStatus(api, `${path}/stockout`, 200, { productCode: bread, unmetUnits: 2 });
  assert.deepEqual([await after(2, 3), await after(3, 4), await after(4, 2)], [[1, true, 2], [2, true, 2], [0, true, 2]]);
  await recount(api, path, { from: 8, to: 0, code: cheese });
  assert.equal((await api.get<OperationDay>("/operation-days/current")).products.find(({ code }) => code === cheese)?.stockout, false);
}, true));

test("a corrected count of stock typed in with a new product keeps the cost it was typed with", () => withBakery(async ({ api }) => {
  const recipe = [{ materialCode: "ADONAN", gramsPerTray: 100 }];
  await expectStatus(api, "/catalog", 201, { code: "PIA", name: "Pia", kind: "Manis", variety: "", unitsPerTray: 10, openingUnits: 10, openingCostIdr: 900, recipe });
  const { path } = await openDay(api, { PIA: 0 });
  await expectStatus(api, `${path}/forecast`, 200, { productCode: "PIA", units: 20 });
  await expectStatus(api, `${path}/production-draft`, 200, { selections: [{ productCode: "PIA", trays: 1, previousTrays: null, usedTrays: 0 }], acknowledgeShortage: false });
  await expectStatus(api, `${path}/production-stage`, 200, { id: randomUUID(), productCode: "PIA", trays: 1, units: 10, usage: { ADONAN: 100 } });
  await recount(api, path, { from: 0, to: 10, code: "PIA" });
  const { lots } = await api.get<SaleSources>(`${path}/sale-sources/PIA`);
  assert.deepEqual(lots.map(({ source, availableUnits, unitCostIdr }) => [source, availableUnits, unitCostIdr]), [["opening", 10, 900], ["production", 10, 250]]);
}, true));

test("a morning count is only corrected with a possible number, on what the page still shows", () => withBakery(async ({ api, pool }) => {
  const { businessDate } = await api.get<OperationDay>("/operation-days/current");
  await recount(api, `/operation-days/${businessDate}`, { from: 0, to: 3 }, 409);
  const { path } = await openDay(api);
  await recount(api, path, { from: 4, to: 5 }, 400);
  await recount(api, path, { from: 3, to: 2 }, 409);
  await recount(api, path, { from: 4, to: 2, code: "TIDAK-ADA" }, 404);
  await recount(api, `/operation-days/${dayAfter(businessDate)}`, { from: 4, to: 2 }, 404);
  for (const units of [-1, 1.5, "2", null]) await expectStatus(api, `${path}/morning/${bread}`, 400, { expectedUnits: 4, units }, "PUT");
  await expectStatus(api, `${path}/morning/${bread}`, 400, { units: 2 }, "PUT");
  assert.deepEqual(await lotBalances(pool, businessDate), [{ id: "opening", baked: businessDate, units: 4 }]);

  // A day that was imported before lots existed has no origins to count again.
  await pool.query("DELETE FROM bread_lots");
  await recount(api, path, { from: 4, to: 2 }, 409);
  assert.equal((await chocolate(api)).morningUnits, 4);
}, true));

test("a correction never mixes with a sale or another correction that arrives at the same time", () => withBakery(async ({ api, pool }) => {
  const { businessDate, path } = await openDay(api);
  const send = (body: object, target: string, method?: string) => api.request(`${path}/${target}`, body, method);
  const answers = await Promise.all([send({ expectedUnits: 4, units: 1 }, `morning/${bread}`, "PUT"), send(sale(3), "sales")]);
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 409]);
  const { availableUnits } = await chocolate(api);
  assert.equal(availableUnits, 1);
  assert.deepEqual((await lotBalances(pool, businessDate)).map(({ units }) => units), [1]);

  const twice = await Promise.all([6, 5].map((units) => send({ expectedUnits: 8, units }, `morning/${cheese}`, "PUT")));
  assert.deepEqual(twice.map(({ status }) => status).sort(), [200, 409]);
}, true));

test("morning waste keeps an unknown cost apart from no waste", () => withBakery(async ({ api, pool }) => {
  const { yesterday } = await storeTwoLots(api);
  await pool.query("UPDATE bread_lots SET unit_cost_idr = NULL WHERE business_date = $1 AND source = 'opening'", [yesterday]);
  const { businessDate } = await openDay(api, { [bread]: 14 });
  const { items } = await api.get<ClosingData>("/closing");
  assert.deepEqual(items.map(({ morningWasteUnits, morningWasteCostIdr }) => [morningWasteUnits, morningWasteCostIdr]), [[1, null], [0, 0]]);
  await closeDay(api, businessDate, { [bread]: { stored: 14 }, [cheese]: { stored: 8 } });
  const saved = await report(api, businessDate);
  assert.equal(saved.day.wasteCostIdr, 0);
  assert.deepEqual(dailyWaste(saved).morning, { units: 1, costIdr: null });
  assert.equal(dailyWaste(saved).costIdr, null);
}, true));

test("trays that failed completely cost their material, although no bread was thrown away", () => withBakery(async ({ api }) => {
  const { businessDate, path } = await openDay(api);
  await expectStatus(api, `${path}/production-draft`, 200, {
    selections: [{ productCode: bread, trays: 2, previousTrays: null, usedTrays: 0 }], acknowledgeShortage: false,
  });
  const stage = { productCode: bread, trays: 1, usage: { ADONAN: 600, COKELAT: 120 } };
  await expectStatus(api, `${path}/production-stage`, 200, { ...stage, id: randomUUID(), units: 0 });
  await expectStatus(api, `${path}/production-stage`, 200, { ...stage, id: randomUUID(), units: 6 });
  const saved = await report(api, businessDate);
  assert.deepEqual([saved.failedBatchCostIdr, dailyWaste(saved).costIdr, dailyWaste(saved).units], [24_000, 24_000, 0], "the second tray is paid by its six breads");
}, true));

test("closing names a bread that sold out without a word about the missing demand, and the dashboard shows the closed day", () => withBakery(async ({ api }) => {
  const { businessDate, path } = await openDay(api);
  const unknown = async () => (await api.get<ClosingData>("/closing")).items.filter(({ demandUnknown }) => demandUnknown).map(({ product }) => product.code);
  assert.deepEqual(await unknown(), []);
  await expectStatus(api, `${path}/sales`, 200, sale(4));
  assert.deepEqual(await unknown(), [bread]);
  await expectStatus(api, `${path}/stockout`, 200, { productCode: bread, unmetUnits: 1 });
  assert.deepEqual(await unknown(), []);
  assert.equal((await api.get<DashboardData>("/dashboard")).lastDay, null);
  await closeDay(api, businessDate, { [bread]: {}, [cheese]: { stored: 7, discarded: 1 } });
  assert.deepEqual((await api.get<DashboardData>("/dashboard")).lastDay,
    { businessDate, soldUnits: 4, demandUnits: 5, incomplete: false, surplusUnits: 8, wasteUnits: 1 });
}, true));

test("a lower count of stock typed in with a new product corrects it instead of adding waste", () => withBakery(async ({ api }) => {
  await expectStatus(api, "/catalog", 201, {
    code: "PIA", name: "Pia", kind: "Manis", variety: "", unitsPerTray: 8, openingUnits: 60, openingCostIdr: 1500, recipe: [],
  });
  const { businessDate } = await openDay(api, { PIA: 6 });
  const item = (await api.get<ClosingData>("/closing")).items.find(({ product }) => product.code === "PIA");
  assert.deepEqual([item?.morningWasteUnits, item?.morningWasteCostIdr, item?.remainingUnits], [0, 0, 6]);
  await closeDay(api, businessDate, { [bread]: { stored: 4 }, [cheese]: { stored: 8 }, PIA: { discarded: 6 } });
  assert.equal(dailyWaste(await report(api, businessDate)).costIdr, 9000);
}, true));

test("stored lots keep their cost while part of them becomes unfit on several mornings", () => withBakery(async ({ api, pool, schema }) => {
  const { yesterday, bakedLot } = await storeTwoLots(api);
  const first = await openDay(api, { [bread]: 14 });
  await closeDay(api, first.businessDate, { [bread]: { stored: 14 }, [cheese]: { stored: 8 } });
  await expectStatus(api, `${first.path}/next`, 200, { nextDate: dayAfter(first.businessDate) });
  const attempts = await Promise.all([12, 0].map((units) => api.request(`/operation-days/${dayAfter(first.businessDate)}/morning`, {
    counts: [{ productCode: bread, units }, { productCode: cheese, units: 0 }],
  })));
  assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 409]);
  const [fit, cost] = attempts[0].ok ? [12, 2 * 1792] : [0, 2 * 1792 + 12 * 2000];
  assert.deepEqual(await lotBalances(pool, dayAfter(first.businessDate)), fit ? [{ id: bakedLot, baked: yesterday, units: fit }] : []);

  await pool.query(schema);
  const { items } = await api.get<ClosingData>("/closing");
  assert.deepEqual(items.map(({ morningWasteUnits, morningWasteCostIdr }) => [morningWasteUnits, morningWasteCostIdr]),
    [[14 - fit, cost], [8, 8 * 2300]]);
  await closeDay(api, dayAfter(first.businessDate), { [bread]: { stored: fit }, [cheese]: {} });
}, true));

test("days confirmed before morning waste existed keep the closing cost they were saved with", () => withBakery(async ({ api, pool }) => {
  const { yesterday } = await storeTwoLots(api);
  const { businessDate } = await openDay(api, { [bread]: 13 });
  await closeDay(api, businessDate, { [bread]: { stored: 12, discarded: 1 }, [cheese]: { stored: 8 } });
  await pool.query("UPDATE daily_product_results SET morning_waste_cost_idr = NULL");
  assert.equal(dailyWaste(await report(api, yesterday)).costIdr, 1792);
  const { morning, closing, costIdr } = dailyWaste(await report(api, businessDate));
  assert.deepEqual({ morning, closing, costIdr }, { morning: { units: 2, costIdr: null }, closing: { units: 1, costIdr: 1792 }, costIdr: null });
}, true));

test("a plan of 0 trays, also one that was lowered, does not hold on to a yield that is corrected later", () => withBakery(async ({ api, pool, schema }) => {
  await pool.query("DELETE FROM sales_history_imports WHERE product_code = $1", [cheese]);
  const { path } = await openDay(api);
  const forecast = (units: number) => expectStatus(api, `${path}/forecast`, 200, { productCode: cheese, units });
  const draft = (trays: number, previousTrays: number | null) => expectStatus(api, `${path}/production-draft`, 200, {
    acknowledgeShortage: false, selections: [{ productCode: cheese, trays, previousTrays, usedTrays: 0 }],
  });
  await forecast(36);
  await draft(3, null);
  await forecast(8);
  await draft(0, 3);
  await pool.query(schema);
  await expectStatus(api, "/catalog/UNY-KJU", 200, {
    code: cheese, name: "Unyil Keju", kind: "Gurih", variety: "Topping keju", unitsPerTray: 20,
    recipe: [{ materialCode: "ADONAN", gramsPerTray: 550 }, { materialCode: "KEJU", gramsPerTray: 100 }], openingUnits: 0, openingCostIdr: null,
  }, "PUT");
  const lowered = (await api.get<ProductionDay>("/production")).products.find(({ code }) => code === cheese);
  assert.deepEqual([lowered?.plan?.plannedTrays, lowered?.unitsPerTray], [0, 20]);
  await draft(1, 0);
  await expectStatus(api, `${path}/production-stage`, 200, {
    id: randomUUID(), productCode: cheese, trays: 1, units: 20, usage: { ADONAN: 550, KEJU: 100 },
  });
}, true));

test("the morning check ignores bread of another bakery and refuses more than was stored", () => withBakery(async ({ api, pool }) => {
  const { businessDate, products } = await api.get<OperationDay>("/operation-days/current");
  await pool.query("INSERT INTO production_days (bakery_id, business_date) VALUES ('dapur-unyil', $1::date - 1)", [businessDate]);
  await pool.query(`INSERT INTO daily_product_results (bakery_id, business_date, product_code, morning_units, produced_units, sold_units)
    VALUES ('dapur-unyil', $1::date - 1, $2, 9, 0, 0)`, [businessDate, bread]);
  await pool.query(`INSERT INTO bread_lots (bakery_id, business_date, product_code, id, origin_date, origin_at, source, available_units, unit_cost_idr, stored_units)
    VALUES ('dapur-unyil', $1::date - 1, $2, 'asing', $1::date - 1, now(), 'production', 0, 9999, 9)`, [businessDate, bread]);
  await expectStatus(api, `/operation-days/${businessDate}/morning`, 400, {
    counts: products.map(({ code, openingUnits }) => ({ productCode: code, units: openingUnits + (code === bread ? 5 : 0) })),
  });
  assert.equal((await chocolate(api)).morningConfirmed, false);

  await openDay(api, { [bread]: 3 });
  assert.deepEqual(await lotBalances(pool, businessDate), [{ id: "opening", baked: businessDate, units: 3 }]);
  const item = (await api.get<ClosingData>("/closing")).items.find(({ product }) => product.code === bread);
  assert.deepEqual([item?.morningWasteUnits, item?.morningWasteCostIdr], [0, 0]);
}, true));

test("a product without a need stays undecided until its forecast asks for bread", () => withBakery(async ({ api, pool }) => {
  await pool.query("DELETE FROM sales_history_imports WHERE product_code = $1", [cheese]);
  const { path } = await openDay(api);
  await expectStatus(api, `${path}/forecast`, 200, { productCode: cheese, units: 8 });
  const selections = [{ productCode: bread, trays: 7 }, { productCode: cheese, trays: 0 }]
    .map((choice) => ({ ...choice, previousTrays: null, usedTrays: 0 }));
  await expectStatus(api, `${path}/production-draft`, 200, { selections, acknowledgeShortage: false });
  assert.equal((await api.get<DashboardData>("/dashboard")).workflow.needsPlanning, false);
  await expectStatus(api, `${path}/forecast`, 200, { productCode: cheese, units: 80 });
  assert.equal((await api.get<DashboardData>("/dashboard")).workflow.needsPlanning, true);
}, true));
