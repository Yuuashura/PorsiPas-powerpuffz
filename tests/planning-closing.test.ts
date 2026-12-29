import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { Pool } from "pg";
import type { ClosingData, ClosingSelection } from "../shared/closing";
import type { ProcessedBatch } from "../shared/processed-stock";
import type { ReportData } from "../shared/reports";
import { saveClosing } from "../server/planning-flow/closing";
import { deriveClosingDraft } from "../src/features/planning-flow/closing/closing-draft";
import { bread, cheese, confirmMorning, expectStatus, planningBakery, readBatches, withBakery, type Api } from "./harness";

async function prepareClosing(api: Api) {
  const { businessDate, dayPath } = await confirmMorning(api);
  const selections: ClosingSelection[] = [
    { productCode: bread, targetCode: "OLH-KRG", allocation: { stored: 1, processed: 2, redirected: 0, discarded: 1 } },
    { productCode: cheese, targetCode: "OLH-KRG", allocation: { stored: 5, processed: 3, redirected: 0, discarded: 0 } },
  ];
  return { businessDate, dayPath, closingPath: `/closing/${businessDate}`, selections };
}

test("closing reloads a product added in another tab without losing the current draft", () => withBakery(async ({ api }) => {
  const { businessDate, closingPath, selections } = await prepareClosing(api);
  const edits = Object.fromEntries(selections.map((choice) => [choice.productCode, choice]));
  const original = deriveClosingDraft(await api.get<ClosingData>("/closing"), edits);
  assert.ok(original.ready);

  const banana = "UNY-PSG";
  await expectStatus(api, "/catalog", 201, {
    code: banana, name: "Unyil Pisang", kind: "Manis", unitsPerTray: 10, openingUnits: 2,
    recipe: [{ materialCode: "ADONAN", gramsPerTray: 500 }],
  });
  await expectStatus(api, `/operation-days/${businessDate}/morning`, 200, {
    counts: [{ productCode: bread, units: 4 }, { productCode: cheese, units: 8 }, { productCode: banana, units: 2 }],
  });
  await expectStatus(api, closingPath, 400, { selections: original.selections });
  const latest = await api.get<ClosingData>("/closing");
  assert.equal(latest.closed, false);
  assert.ok(latest.items.every((item) => item.allocation === null));
  const refreshed = deriveClosingDraft(latest, edits);
  assert.equal(refreshed.incompleteCount, 1);
  assert.equal(refreshed.rows.find((row) => row.product.code === banana)?.unallocatedUnits, 2);
  assert.deepEqual(refreshed.selections.filter((row) => row.productCode !== banana), original.selections);

  const complete = deriveClosingDraft(latest, {
    ...edits, [banana]: { allocation: { stored: 2, processed: 0, redirected: 0, discarded: 0 }, targetCode: null },
  });
  assert.ok(complete.ready);
  await expectStatus(api, closingPath, 200, { selections: complete.selections });
  const { report } = await api.get<ReportData>("/reports");
  assert.deepEqual(report?.outcomes, complete.units);
  assert.equal(report?.day.wasteCostIdr, complete.wasteCostIdr);
}, true));

test("closing checks the latest stock per product after another tab records a sale", () => withBakery(async ({ api }) => {
  const { businessDate, closingPath, selections } = await prepareClosing(api);
  await expectStatus(api, `/operation-days/${businessDate}/sales`, 200, {
    id: randomUUID(), productCode: bread, units: 1,
  });
  const rejection = await expectStatus(api, closingPath, 400, { selections });
  assert.match((await rejection.json()).message, /Unyil Cokelat.*3 roti/);
  const day = await api.get<ClosingData>("/closing");
  assert.equal(day.closed, false);
  assert.equal((await readBatches(api)).length, 0);
  const [chocolate, cheeseBread] = selections;
  const corrected = { ...chocolate, allocation: { ...chocolate.allocation, stored: 0 } };
  await expectStatus(api, closingPath, 200, { selections: [corrected, cheeseBread] });
}, true));

test("planning closing commits identical simultaneous requests once and rejects later changes", () => withBakery(async ({ api }) => {
  const { closingPath, selections } = await prepareClosing(api);
  const responses = await Promise.all([
    expectStatus(api, closingPath, 200, { selections }),
    expectStatus(api, closingPath, 200, { selections }),
  ]);
  for (const response of responses) assert.deepEqual(await response.json(), { processedUnits: 5 });

  await expectStatus(api, closingPath, 200, { selections: [...selections].reverse() });
  const [chocolate, cheeseBread] = selections;
  const changedAllocation = { ...chocolate.allocation, stored: 0, redirected: 1 };
  await expectStatus(api, closingPath, 409, { selections: [{ ...chocolate, allocation: changedAllocation }, cheeseBread] });
  await expectStatus(api, closingPath, 409, { selections: [{ ...chocolate, targetCode: "OLH-PDG" }, cheeseBread] });

  const { report } = await api.get<ReportData>("/reports");
  assert.ok(report?.day.closed);
  assert.deepEqual(report.outcomes, { stored: 6, processed: 5, redirected: 0, discarded: 1 });
  assert.equal(report.processedBatches.length, 1);
  assert.equal(report.processedBatches[0].productCode, "OLH-KRG");
  assert.deepEqual(report.processedBatches[0].inputs, [
    { productCode: "UNY-CKT", name: "Unyil Cokelat", units: 2 }, { productCode: "UNY-KJU", name: "Unyil Keju", units: 3 },
  ]);
}, true));

test("planning closing saves only the winning processing target in a race", () => withBakery(async ({ api }) => {
  const { closingPath, selections } = await prepareClosing(api);
  const alternatives = [selections, [{ ...selections[0], targetCode: "OLH-PDG" }, selections[1]]];
  const responses = await Promise.all(alternatives.map((choice) => api.request(closingPath, { selections: choice })));
  assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 409]);
  const winner = alternatives[responses.findIndex(({ status }) => status === 200)];
  const day = await api.get<ClosingData>("/closing");
  assert.deepEqual(day.items.map(({ product, allocation, targetCode }) => ({ productCode: product.code, allocation, targetCode })), winner);
  const batches = await readBatches<ProcessedBatch>(api);
  assert.equal(batches.length, new Set(winner.map(({ targetCode }) => targetCode)).size);
  assert.equal(batches.flatMap(({ inputs }) => inputs).length, 2);
}, true));

async function closingSnapshot(pool: Pool) {
  const { rows } = await pool.query(`
    SELECT (SELECT jsonb_agg(d) FROM production_days d) AS days,
           (SELECT jsonb_agg(r ORDER BY r.product_code) FROM daily_product_results r) AS results,
           (SELECT jsonb_agg(l ORDER BY l.product_code, l.id) FROM bread_lots l) AS lots,
           (SELECT jsonb_agg(p) FROM production_plan p) AS plans,
           (SELECT jsonb_agg(b) FROM drying_batches b) AS batches,
           (SELECT jsonb_agg(i) FROM drying_inputs i) AS inputs`);
  return rows[0];
}

test("planning closing rolls back all writes when the final day update fails", () => withBakery(async ({ api, pool }) => {
  const { businessDate, closingPath, selections } = await prepareClosing(api);
  await expectStatus(api, `/operation-days/${businessDate}/production-draft`, 200, {
    selections: [{ productCode: bread, trays: 1, previousTrays: null, usedTrays: 0 }], acknowledgeShortage: false,
  });
  const before = await closingSnapshot(pool);
  await pool.query("ALTER TABLE production_days ADD CONSTRAINT fail_closing CHECK (closed_at IS NULL)");
  await assert.rejects(saveClosing(pool, planningBakery, businessDate, selections), { code: "23514", constraint: "fail_closing" });
  assert.deepEqual(await closingSnapshot(pool), before);

  await pool.query("ALTER TABLE production_days DROP CONSTRAINT fail_closing");
  await expectStatus(api, closingPath, 200, { selections });
  assert.equal((await pool.query("SELECT 1 FROM production_plan WHERE closed_at IS NOT NULL")).rowCount, 1);
  assert.equal((await readBatches(api)).length, 1);
}, true));

test("planning closing isolates targets and matching product codes across bakeries", () => withBakery(async ({ api, pool }) => {
  const { businessDate, closingPath, selections } = await prepareClosing(api);
  await pool.query(`INSERT INTO products (bakery_id, code, name, kind, variety, stock_unit)
    VALUES ('dapur-unyil', 'OLH-LAIN', 'Olahan toko lain', 'Olahan', '', 'bungkus')`);
  await pool.query("INSERT INTO production_days (bakery_id, business_date) VALUES ('dapur-unyil', $1)", [businessDate]);
  await pool.query(`INSERT INTO daily_product_results
    (bakery_id, business_date, product_code, morning_units, produced_units, sold_units)
    VALUES ('dapur-unyil', $1, $2, 4, 0, 0)`, [businessDate, bread]);

  await expectStatus(api, closingPath, 400, { selections: [{ ...selections[0], targetCode: "OLH-LAIN" }, selections[1]] });
  assert.equal((await api.get<ClosingData>("/closing")).closed, false);
  await expectStatus(api, closingPath, 200, { selections });
  const other = await pool.query(`SELECT closed_at, stored_units FROM production_days JOIN daily_product_results
    USING (bakery_id, business_date) WHERE bakery_id = 'dapur-unyil'`);
  assert.deepEqual(other.rows, [{ closed_at: null, stored_units: null }]);
  assert.equal((await pool.query("SELECT 1 FROM drying_batches WHERE bakery_id = 'dapur-unyil'")).rowCount, 0);
}, true));

for (const wasteCostIdr of [1792, null]) {
  test(`planning closing preserves historical waste cost (${wasteCostIdr}) after cost changes`, () => withBakery(async ({ api, pool }) => {
    const updateCost = "UPDATE daily_product_results SET unit_cost_idr = $1 WHERE bakery_id = $2 AND product_code = $3";
    await pool.query(updateCost, [wasteCostIdr, planningBakery, bread]);
    const { businessDate, closingPath, selections } = await prepareClosing(api);
    await expectStatus(api, closingPath, 200, { selections });
    await pool.query(updateCost, [9999, planningBakery, bread]);
    const { report } = await api.get<ReportData>(`/reports/${businessDate}`);
    assert.equal(report?.day.wasteCostIdr, wasteCostIdr);
    assert.equal(report?.outcomes.discarded, 1);
  }, true));
}
