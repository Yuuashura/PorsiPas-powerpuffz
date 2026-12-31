import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { Pool } from "pg";
import type { SaleSources } from "../shared/bread-stock";
import type { DashboardData } from "../shared/dashboard";
import type { ForecastDay } from "../shared/forecast";
import { dayAfter, type OperationDay } from "../shared/operations";
import type { ProcessedBatch, ProcessedStock } from "../shared/processed-stock";
import type { ProductionDay } from "../shared/production";
import type { ReportData } from "../shared/reports";
import { nextDailyAction } from "../src/features/planning-flow/next-action";
import {
  apiClient, bread, cheese, confirmMorning, expectStatus, planningBakery, readBatches, readMaterials, withBakery, type Api,
} from "./harness";

const nextStep = async (api: Api) => nextDailyAction(await api.get<DashboardData>("/dashboard"));

test("operational reads and writes require a bakery session", () => withBakery(async ({ base }) => {
  const anonymous = apiClient(base, "");
  const endpoints: [path: string, body?: object][] = [
    ["/dashboard"],
    ["/shifts/start", {}],
    ["/shifts/2026-12-14/1/production", {}],
    ["/shifts/2026-12-14/1/end", {}],
    ["/inventory/movements"],
    ["/inventory/materials"],
    ["/inventory/materials", { code: "FLOUR", name: "Tepung", stockGrams: 500 }],
    ["/inventory/adjustments", {}],
  ];
  for (const [path, body] of endpoints) {
    const response = await anonymous.request(path, body);
    assert.equal(response.status, 401, path);
  }
}));

/** Plans two trays while the dough is short, which needs an explicit acknowledgement, and more than the oven holds is refused. */
async function saveShortDraft(api: Api, dayPath: string) {
  await expectStatus(api, "/inventory/adjustments", 200, {
    id: randomUUID(), materialCode: "ADONAN", kind: "correction", grams: 600, expectedGrams: 20000, note: "Hasil hitung fisik",
  });
  const plan = { productCode: bread, trays: 2, previousTrays: null, usedTrays: 0 };
  const path = `${dayPath}/production-draft`;
  await expectStatus(api, path, 409, { selections: [{ ...plan, trays: 13 }], acknowledgeShortage: true });
  await expectStatus(api, path, 409, { selections: [plan], acknowledgeShortage: false });
  await expectStatus(api, path, 200, { selections: [plan], acknowledgeShortage: true });
  assert.equal((await readMaterials(api)).find(({ code }) => code === "ADONAN")?.stockGrams, 600);
}

/** Bakes the two planned trays in stages, with a dearer dough for the second one. */
async function bakeTwoStages(api: Api, dayPath: string) {
  const path = `${dayPath}/production-stage`;
  const first = { id: randomUUID(), productCode: bread, trays: 1, units: 12, usage: { ADONAN: 100, COKELAT: 20 } };
  await expectStatus(api, path, 409, { ...first, usage: { ADONAN: 100, COKELAT: 3501 } });
  assert.equal((await readMaterials(api)).find(({ code }) => code === "ADONAN")?.stockGrams, 600);
  assert.deepEqual((await api.get<ProductionDay>("/production")).stages, []);
  await Promise.all([expectStatus(api, path, 200, first), expectStatus(api, path, 200, first)]);
  await expectStatus(api, "/inventory/materials/ADONAN/price", 200, { costPerKgIdr: 30000 }, "PUT");
  const second = { ...first, id: randomUUID() };
  await expectStatus(api, path, 200, second);
  assert.equal((await api.get<DashboardData>("/dashboard")).workflow.remainingTrays, 0);
  return { first: first.id, second: second.id };
}

/** Sells five from the oldest lots first, then moves the whole sale to the second stage. */
async function sellAndCorrectSource(
  { api, pool, dayPath }: { api: Api; pool: Pool; dayPath: string }, stages: { first: string; second: string },
) {
  const sale = { id: randomUUID(), productCode: bread, units: 5 };
  await expectStatus(api, `${dayPath}/sales`, 200, sale);
  const sourcePath = `${dayPath}/sale-sources/${bread}`;
  const sources = await api.get<SaleSources>(sourcePath);
  const costs = new Map(sources.lots.map(({ id, unitCostIdr }) => [id, unitCostIdr]));
  assert.deepEqual([costs.get(stages.first), costs.get(stages.second)], [333, 375]);
  const openingLot = sources.lots.find(({ source }) => source === "opening");
  assert.ok(openingLot);
  assert.deepEqual(Object.fromEntries(sources.sales[0].portions.map(({ lotId, units }) => [lotId, units])),
    { [openingLot.id]: 4, [stages.first]: 1 });
  await expectStatus(api, `${sourcePath}/${sale.id}`, 200, { portions: [{ lotId: stages.second, units: 5 }] }, "PUT");
  const corrected = await pool.query(
    "SELECT lot_id, units FROM sale_lot_sources WHERE bakery_id = $1 AND sale_id = $2", [planningBakery, sale.id],
  );
  assert.deepEqual(corrected.rows, [{ lot_id: stages.second, units: 5 }]);
  assert.equal((await api.get<OperationDay>("/operation-days/current")).products[0].availableUnits, 23);
}

/** Closes the day with bread for all four destinations; the same answer twice is saved once. */
async function closeDay(api: Api, businessDate: string) {
  const selections = [
    { productCode: bread, targetCode: "OLH-KRG", allocation: { stored: 5, processed: 14, redirected: 2, discarded: 2 } },
    { productCode: cheese, targetCode: "OLH-PDG", allocation: { stored: 0, processed: 8, redirected: 0, discarded: 0 } },
  ];
  const path = `/closing/${businessDate}`;
  await expectStatus(api, path, 400, { selections: [{ ...selections[0], targetCode: bread }, selections[1]] });
  await expectStatus(api, path, 200, { selections });
  await expectStatus(api, path, 200, { selections });
  assert.equal((await nextStep(api)).label, "Mulai hari berikutnya");
}

/** Packs the dried bread into three, sells one, gives one away and may not take out more than is left. */
async function packDriedBread(api: Api) {
  const processed = await readBatches<ProcessedBatch>(api);
  assert.deepEqual(processed.map(({ unit, outputUnits }) => [unit, outputUnits]), [["porsi", null], ["bungkus", null]]);
  const batch = processed.find(({ unit }) => unit === "bungkus");
  assert.ok(batch);
  const path = `/drying/${batch.id}/confirm`;
  for (const [outputUnits, status] of [[3, 200], [3, 200], [4, 409]]) await expectStatus(api, path, status, { outputUnits });
  const exit = { id: randomUUID(), productCode: batch.productCode, units: 1, kind: "sale" };
  await expectStatus(api, "/drying/exits", 201, exit);
  await expectStatus(api, "/drying/exits", 200, exit);
  await expectStatus(api, "/drying/exits", 409, { ...exit, id: randomUUID(), units: 3, kind: "other" });
  await expectStatus(api, "/drying/exits", 201, { ...exit, id: randomUUID(), kind: "other" });
  const stock = await api.get<ProcessedStock[]>("/drying/stock");
  assert.equal(stock.find(({ unit }) => unit === "bungkus")?.availableUnits, 1);
  return batch.id;
}

async function checkReport({ api, pool }: { api: Api; pool: Pool }, businessDate: string, batchId: string) {
  const { report } = await api.get<ReportData>(`/reports/${businessDate}`);
  assert.ok(report?.day.closed);
  assert.equal(report.day.wasteCostIdr, 3584);
  assert.deepEqual(report.outcomes, { stored: 5, processed: 22, redirected: 2, discarded: 2 });
  assert.equal(report.processedExits[0].otherUnits, 1);
  assert.equal(report.day.materialUsage.find(({ code }) => code === "ADONAN")?.grams, 200);
  const saved = await pool.query(
    `SELECT d.waste_cost_idr::float8 AS waste_cost_idr, b.output_units, b.output_unit FROM production_days d
      JOIN drying_batches b USING (bakery_id, business_date)
      WHERE d.bakery_id = $1 AND d.business_date = $2 AND b.id = $3`, [planningBakery, businessDate, batchId],
  );
  assert.deepEqual(saved.rows, [{ waste_cost_idr: 3584, output_units: 3, output_unit: "bungkus" }]);
}

test("a planning day runs from the morning count to the next day", () => withBakery(async ({ api, pool }) => {
  assert.equal((await nextStep(api)).path, "/stok-pagi");
  const forecast = (await api.get<ForecastDay>("/forecast")).products.find(({ code }) => code === bread);
  assert.deepEqual([forecast?.wma, forecast?.sma], [83, 80]);
  const today = (await api.get<OperationDay>("/operation-days/current")).businessDate;
  await expectStatus(api, `/operation-days/${today}/sales`, 409, { id: randomUUID(), productCode: bread, units: 5 });

  const { businessDate, dayPath } = await confirmMorning(api);
  await saveShortDraft(api, dayPath);
  assert.equal((await nextStep(api)).path, "/produksi");
  const stages = await bakeTwoStages(api, dayPath);
  await sellAndCorrectSource({ api, pool, dayPath }, stages);
  await closeDay(api, businessDate);
  await checkReport({ api, pool }, businessDate, await packDriedBread(api));

  await expectStatus(api, `${dayPath}/next`, 200, { nextDate: dayAfter(businessDate) });
  const tomorrow = await api.get<OperationDay>("/operation-days/current");
  assert.equal(tomorrow.products[0].openingUnits, 5);
  assert.equal(tomorrow.products[0].morningConfirmed, false);
  assert.equal((await nextStep(api)).path, "/stok-pagi");
  assert.equal((await api.get<ProductionDay>("/production")).products[0].plan, null);
}, true));
