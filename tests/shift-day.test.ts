import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { Pool } from "pg";
import type { Activity } from "../shared/activity";
import type { Page } from "../shared/paging";
import type {
  DryingBatch, MaterialUse, ProductionDashboard, ProductionReport, ShiftSubmission,
} from "../shared/shifts";
import {
  bread, expectStatus, readBatches, readMaterials, readMovements, signIn, signInSuperadmin, withBakery, type Api,
} from "./harness";

function shiftPath(dashboard: ProductionDashboard) {
  assert.ok(dashboard.shift);
  return `/shifts/${dashboard.businessDate}/${dashboard.shift.shiftNumber}`;
}

async function start(api: Api) {
  const response = await api.request("/shifts/start", {});
  assert.equal(response.status, 201, await response.text());
  return api.dashboard();
}

function submission(
  dashboard: ProductionDashboard, ending: ShiftSubmission["ending"], physicalUnits: number, dryingUnits: number,
  usage: MaterialUse[] = [],
): ShiftSubmission {
  assert.ok(dashboard.shift);
  return {
    id: randomUUID(), revision: dashboard.shift.revision, ending, usage,
    counts: dashboard.products.map(({ product }) => ({
      productCode: product.code,
      physicalUnits: product.code === bread ? physicalUnits : 0,
      dryingUnits: product.code === bread ? dryingUnits : 0,
    })),
  };
}

async function materialsFor(api: Api, getUsedGrams: (code: string, stockGrams: number) => number) {
  return (await readMaterials(api)).map(({ code, stockGrams }) => ({ materialCode: code, usedGrams: getUsedGrams(code, stockGrams) }));
}

const breadOf = <Row extends { productCode: string }>(rows: Row[]) => rows.find(({ productCode }) => productCode === bread);
const breadStock = ({ products }: ProductionDashboard) => products.find(({ product }) => product.code === bread)?.latestStock;

/** First shift of the day: bakes 80, receives material twice with one id, then hands 15 over with 5 to dry. */
async function handOverFirstShift(api: Api) {
  const first = await start(api);
  const entry = { id: randomUUID(), productCode: bread, producedUnits: 80 };
  const receipt = { id: randomUUID(), materialCode: "ADONAN", kind: "receipt", grams: 200, note: "" };
  await expectStatus(api, "/inventory/adjustments", 200, receipt);
  await expectStatus(api, `${shiftPath(first)}/production`, 201, entry);
  await expectStatus(api, `${shiftPath(first)}/production`, 200, entry);
  const counted = await api.dashboard();
  const handover = submission(counted, "handover", 15, 5);
  await Promise.all([
    expectStatus(api, `${shiftPath(counted)}/end`, 200, handover),
    expectStatus(api, `${shiftPath(counted)}/end`, 200, handover),
  ]);
  return first.businessDate;
}

/** Second shift: bakes 20, then closes the day twice with one id and 4 breads left. */
async function closeSecondShift(api: Api) {
  const second = await api.dashboard();
  assert.equal(second.shift?.shiftNumber, 2);
  assert.deepEqual(breadStock(second), { physicalUnits: 15, carriedUnits: 10 });
  await expectStatus(api, `${shiftPath(second)}/production`, 201, { id: randomUUID(), productCode: bread, producedUnits: 20 });
  const usage = await materialsFor(api, (code) => code === "ADONAN" ? 300 : 0);
  const latest = await api.dashboard();
  const closing = submission(latest, "closing", 4, 0, usage);
  for (let attempt = 0; attempt < 2; attempt += 1) await expectStatus(api, `${shiftPath(latest)}/end`, 200, closing);
  const closed = await api.dashboard();
  assert.equal(closed.shift?.ending, "closing");
  assert.deepEqual(breadStock(closed), { physicalUnits: 4, carriedUnits: 0 });
  await expectStatus(api, "/shifts/start", 409, {});
}

/** Confirms the packages of the closing batch; the same answer again is fine, another number is not. */
async function packClosingBatch(api: Api) {
  const drying = await readBatches<DryingBatch>(api);
  assert.equal(drying.length, 2);
  assert.ok(drying.every(({ outputPackages }) => outputPackages === null));
  const batch = drying.find(({ sourceShift }) => sourceShift === 2);
  assert.ok(batch);
  for (const outputPackages of [3, 3]) await expectStatus(api, `/drying/${batch.id}/confirm`, 200, { outputPackages });
  await expectStatus(api, `/drying/${batch.id}/confirm`, 409, { outputPackages: 4 });
  return batch.id;
}

test("production, handover, closing and late package results keep distinct quantities", () => withBakery(async ({ api }) => {
  const businessDate = await handOverFirstShift(api);
  await closeSecondShift(api);
  const batchId = await packClosingBatch(api);
  const report = (await api.get<ProductionReport>(`/reports?date=${businessDate}`)).day;
  assert.ok(report);
  const firstShift = report.shifts.find(({ shiftNumber }) => shiftNumber === 1);
  assert.deepEqual(breadOf(firstShift?.products ?? [])?.latestStock, { physicalUnits: 15, carriedUnits: 10 });
  assert.deepEqual(breadOf(report.products), {
    productCode: bread, name: "Unyil Cokelat", producedUnits: 100, dryingUnits: 9,
    latestStock: { physicalUnits: 4, carriedUnits: 0 },
  });
  assert.deepEqual(report.materials.find(({ materialCode }) => materialCode === "ADONAN"),
    { materialCode: "ADONAN", name: "Adonan dasar", receivedGrams: 200, usedGrams: 300 });
  assert.equal(report.batches.find(({ id }) => id === batchId)?.outputPackages, 3);
  const usage = (await readMovements(api)).filter(({ kind }) => kind === "usage");
  assert.deepEqual(usage.map(({ beforeGrams, afterGrams }) => beforeGrams - afterGrams), [300]);
}));

test("invalid or stale handovers and insufficient materials preserve shift, stock and queue", () => withBakery(async ({ api, pool }) => {
  const first = await start(api);
  const handover = submission(first, "handover", 2, 3);
  assert.equal((await api.request(`${shiftPath(first)}/end`, handover)).status, 400);
  const entry = { id: randomUUID(), productCode: bread, producedUnits: 10 };
  assert.equal((await api.request(`${shiftPath(first)}/production`, entry)).status, 201);
  assert.equal((await api.request(`${shiftPath(first)}/end`, submission(first, "handover", 2, 1))).status, 409);

  const latest = await api.dashboard();
  const before = (await readMaterials(api));
  const tooMuch = await materialsFor(api, (code, stock) => code === "ADONAN" ? stock + 1 : 1);
  assert.equal((await api.request(`${shiftPath(latest)}/end`, submission(latest, "closing", 2, 2, tooMuch))).status, 409);
  assert.equal((await api.dashboard()).shift?.ending, null);
  assert.deepEqual((await readMaterials(api)), before);
  assert.deepEqual(await readBatches<DryingBatch>(api), []);
  assert.equal((await pool.query("SELECT 1 FROM shift_stock_counts")).rowCount, 0);
  assert.equal((await pool.query("SELECT 1 FROM daily_material_usage")).rowCount, 0);

  const valid = await materialsFor(api, () => 0);
  assert.equal((await api.request(`${shiftPath(latest)}/end`, submission(latest, "closing", 0, 0, valid))).status, 200);
  assert.deepEqual(await readBatches<DryingBatch>(api), []);
  assert.equal((await api.request(`${shiftPath(latest)}/production`, { ...entry, id: randomUUID() })).status, 409);
}));

/** Opens a second shift bakery through the superadmin and signs in with a differently written address. */
async function secondBakery(pool: Pool, base: string) {
  const account = { name: "Bakery Dua", email: "staf@example.test", password: randomUUID() };
  await expectStatus(await signInSuperadmin(pool, base), "/accounts", 201, account);
  await pool.query("UPDATE bakeries SET operation_mode = 'shift' WHERE id = (SELECT bakery_id FROM workspace_accounts WHERE email = $1)", [account.email]);
  return signIn(base, { ...account, email: " STAF@example.test " });
}

test("a second bakery sees nothing of the first one", () => withBakery(async ({ api, base, pool }) => {
  const first = await start(api);
  await expectStatus(api, `${shiftPath(first)}/end`, 200, submission(first, "handover", 4, 4));
  const [batch] = await readBatches<DryingBatch>(api);
  const other = await secondBakery(pool, base);
  assert.deepEqual((await other.dashboard()).products, []);
  assert.deepEqual(await readMaterials(other), []);
  assert.deepEqual(await other.get<ProductionReport>("/reports"), { dates: [], day: null });
  await expectStatus(other, `/drying/${batch.id}/confirm`, 404, { outputPackages: 4 });
  await expectStatus(other, `${shiftPath(first)}/end`, 404, submission(first, "handover", 4, 1));
}));

test("a repeated start or drying result leaves one entry in the history", () => withBakery(async ({ api }) => {
  const first = await start(api);
  await expectStatus(api, "/shifts/start", 200, {});
  await expectStatus(api, `${shiftPath(first)}/end`, 200, submission(first, "handover", 4, 4));
  const [batch] = await readBatches<DryingBatch>(api);
  for (let attempt = 0; attempt < 2; attempt += 1) await expectStatus(api, `/drying/${batch.id}/confirm`, 200, { outputPackages: 3 });
  const { rows } = await api.get<Page<Activity>>("/activity?kind=change");
  assert.deepEqual(rows.map(({ summary }) => summary), ["Mengonfirmasi hasil olahan Roti Kering", "Mengakhiri shift 1", "Memulai hari produksi"]);
}));

test("two bakeries with the same product code keep their own production", () => withBakery(async ({ api, base, pool }) => {
  await start(api);
  const other = await secondBakery(pool, base);
  const product = { code: bread, name: "Roti Toko Dua", kind: "Manis", variety: "" };
  await expectStatus(other, "/catalog", 201, product);
  await expectStatus(other, "/inventory/materials", 201, { code: "ADONAN", name: "Tepung", stockGrams: 50 });
  const second = await start(other);
  assert.equal(second.products[0].product.name, product.name);
  const entry = { id: randomUUID(), productCode: bread, producedUnits: 8 };
  const path = `${shiftPath(second)}/production`;
  const requests = await Promise.all([other.request(path, entry), other.request(path, entry)]);
  assert.deepEqual(requests.map(({ status }) => status).sort(), [200, 201]);
  assert.equal((await other.dashboard()).products[0].producedUnits, 8);
  assert.equal((await api.dashboard()).products.find(({ product: item }) => item.code === bread)?.producedUnits, 0);
}));

test("a shift bakery without dried bread gets that product with its first batch", () => withBakery(async ({ api, pool }) => {
  await pool.query("DELETE FROM products WHERE code = 'OLH-KRG'");
  const first = await start(api);
  await expectStatus(api, `${shiftPath(first)}/end`, 200, submission(first, "handover", 4, 0));
  assert.equal((await pool.query("SELECT 1 FROM products WHERE code = 'OLH-KRG'")).rowCount, 0);
  const second = await api.dashboard();
  await expectStatus(api, `${shiftPath(second)}/end`, 200, submission(second, "handover", 4, 4));
  assert.deepEqual((await pool.query("SELECT name, kind FROM products WHERE code = 'OLH-KRG'")).rows, [{ name: "Roti Kering", kind: "Olahan" }]);
  assert.equal((await readBatches(api)).length, 1);
}));

test("schema upgrade preserves confirmed historical pieces and keeps them out of the package queue", () => withBakery(async ({ api, pool, schema }) => {
  await pool.query(`
    ALTER TABLE drying_batches DROP CONSTRAINT drying_source_shift, DROP COLUMN source_shift,
      DROP COLUMN output_packages, DROP COLUMN packaged_at;
    INSERT INTO production_days (bakery_id, business_date, closed_at) VALUES ('dapur-unyil', '2025-01-01', now());
    INSERT INTO daily_product_results
      (bakery_id, business_date, product_code, morning_units, produced_units, sold_units, stored_units, processed_units,
       redirected_units, discarded_units)
    VALUES ('dapur-unyil', '2025-01-01', 'UNY-CKT', 0, 12, 9, 0, 3, 0, 0);
    INSERT INTO drying_batches (bakery_id, id, business_date, product_code, output_pieces, confirmed_at)
    VALUES ('dapur-unyil', 'old-olah', '2025-01-01', 'OLH-KRG', 6, now());
    INSERT INTO drying_inputs (bakery_id, batch_id, product_code, input_units)
    VALUES ('dapur-unyil', 'old-olah', 'UNY-CKT', 3);
  `);
  await pool.query(schema);
  await pool.query(schema);
  const [old] = await readBatches<DryingBatch>(api);
  assert.equal(old.outputPieces, 6);
  assert.equal(old.outputPackages, null);
  assert.equal((await api.dashboard()).pendingBatches, 0);
  assert.equal((await api.request("/drying/old-olah/confirm", { outputPackages: 1 })).status, 404);
  const report = (await api.get<ProductionReport>("/reports?date=2025-01-01")).day;
  assert.equal(report?.products[0].producedUnits, 12);
  assert.equal(report?.batches[0].outputPieces, 6);
}));
