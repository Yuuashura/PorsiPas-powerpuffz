import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";
import { Pool } from "pg";
import type { InventoryData } from "../shared/inventory";
import type { DashboardData } from "../shared/contracts";
import { nextDailyAction } from "../src/features/planning-flow/daily-steps";
import { deriveClosingDraft } from "../src/features/planning-flow/closing/closing-draft";
import type { PlanningCatalogData } from "../shared/catalog";
import type { ClosingData, ClosingSelection } from "../shared/closing";
import type { DemandRecord, ForecastDay } from "../shared/forecast";
import type { OperationDay } from "../shared/operations";
import type { SaleSources } from "../shared/bread-stock";
import type { ProcessedStockData } from "../shared/processed-stock";
import type { ProductionDay } from "../shared/production";
import type { ReportData } from "../shared/reports";
import type { DryingBatch, MaterialUse, ProductionDashboard, ProductionReport, ShiftSubmission } from "../shared/shifts";
import { createApi } from "../server/api";
import { connectDatabase } from "../server/database";
import { confirmProductionStage } from "../server/planning-flow/production-stages";
import { saveClosing } from "../server/planning-flow/closing";

function apiClient(apiBaseUrl: string, sessionCookie: string) {
  async function request(path: string, body?: object, method = "POST") {
    return globalThis.fetch(`${apiBaseUrl}${path}`, {
      method: body ? method : "GET",
      headers: { Cookie: sessionCookie, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  async function get<T>(path: string): Promise<T> {
    const response = await request(path);
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
  }
  return { request, get, dashboard: () => get<ProductionDashboard>("/dashboard") };
}

async function withBakery(run: (context: {
  api: ReturnType<typeof apiClient>; pool: Pool; base: string; schema: string;
}) => Promise<void>, planning = false) {
  const admin = connectDatabase();
  const schemaName = `test_porsipas_${randomBytes(6).toString("hex")}`;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, options: `-c search_path=${schemaName}` });
  const app = express().use("/api", createApi(pool));
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    await admin.query(`CREATE SCHEMA ${schemaName}`);
    const [schema, demo] = await Promise.all([
      readFile(new URL("../db/schema.sql", import.meta.url), "utf8"),
      readFile(new URL("../db/demo.sql", import.meta.url), "utf8"),
    ]);
    await pool.query(`${schema} ${demo}`);
    if (planning) await pool.query(await readFile(new URL("../db/planning-demo.sql", import.meta.url), "utf8"));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
    const session = await globalThis.fetch(`${base}/session/demo`, { method: "POST" });
    assert.equal(session.status, 200, await session.clone().text());
    const cookie = session.headers.getSetCookie()[0].split(";")[0];
    await run({ api: apiClient(base, cookie), pool, base, schema });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.end();
    await admin.query(`DROP SCHEMA IF EXISTS ${schemaName} CASCADE`);
    await admin.end();
  }
}

type Api = ReturnType<typeof apiClient>;
const bread = "UNY-CKT";
const cheese = "UNY-KJU";
const planningBakery = "demo-perencanaan-porsipas";

async function expectStatus(api: Api, path: string, expectedStatus: number, body?: object, method?: string) {
  const result = await api.request(path, body, method);
  assert.equal(result.status, expectedStatus, `${path} ${await result.clone().text()}`);
  return result;
}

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
  const inventory = await api.get<InventoryData>("/inventory");
  return inventory.materials.map(({ code, stockGrams }) => ({ materialCode: code, usedGrams: getUsedGrams(code, stockGrams) }));
}

test("operational reads and writes require a bakery session", () => withBakery(async ({ base }) => {
  const anonymous = apiClient(base, "");
  const endpoints: [path: string, body?: object][] = [
    ["/dashboard"],
    ["/shifts/start", {}],
    ["/shifts/2026-12-14/1/production", {}],
    ["/shifts/2026-12-14/1/end", {}],
    ["/inventory"],
    ["/inventory/materials"],
    ["/inventory/materials", { code: "FLOUR", name: "Tepung", stockGrams: 500 }],
    ["/inventory/adjustments", {}],
  ];
  for (const [path, body] of endpoints) {
    const response = await anonymous.request(path, body);
    assert.equal(response.status, 401, path);
  }
}));

test("production, handover, closing and late package results keep distinct quantities", () => withBakery(async ({ api }) => {
  const first = await start(api);
  const entry = { id: randomUUID(), productCode: bread, producedUnits: 80 };
  const materialReceipt = { id: randomUUID(), materialCode: "ADONAN", kind: "receipt", grams: 200, note: "" };
  assert.equal((await api.request("/inventory/adjustments", materialReceipt)).status, 200);
  assert.equal((await api.request(`${shiftPath(first)}/production`, entry)).status, 201);
  assert.equal((await api.request(`${shiftPath(first)}/production`, entry)).status, 200);
  const counted = await api.dashboard();
  const handover = submission(counted, "handover", 15, 5);
  const endings = await Promise.all([api.request(`${shiftPath(counted)}/end`, handover), api.request(`${shiftPath(counted)}/end`, handover)]);
  assert.deepEqual(endings.map((result) => result.status), [200, 200]);
  const second = await api.dashboard();
  assert.equal(second.shift?.shiftNumber, 2);
  const handoverStock = second.products.find(({ product }) => product.code === bread)?.latestStock;
  assert.deepEqual(handoverStock, { physicalUnits: 15, carriedUnits: 10 });
  assert.equal((await api.request(`${shiftPath(second)}/production`, { ...entry, id: randomUUID(), producedUnits: 20 })).status, 201);

  const usage = await materialsFor(api, (code) => code === "ADONAN" ? 300 : 0);
  const latest = await api.dashboard();
  const closing = submission(latest, "closing", 4, 0, usage);
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await api.request(`${shiftPath(latest)}/end`, closing);
    assert.equal(response.status, 200, await response.text());
  }
  const closedDashboard = await api.dashboard();
  assert.equal(closedDashboard.shift?.ending, "closing");
  assert.equal((await api.request("/shifts/start", {})).status, 409);
  const drying = await api.get<DryingBatch[]>("/drying");
  assert.equal(drying.length, 2);
  assert.ok(drying.every(({ outputPackages }) => outputPackages === null));
  const finalBatch = drying.find(({ sourceShift }) => sourceShift === 2);
  assert.ok(finalBatch);
  for (const packages of [3, 3]) {
    assert.equal((await api.request(`/drying/${finalBatch.id}/confirm`, { outputPackages: packages })).status, 200);
  }
  assert.equal((await api.request(`/drying/${finalBatch.id}/confirm`, { outputPackages: 4 })).status, 409);
  const report = (await api.get<ProductionReport>(`/reports?date=${first.businessDate}`)).day;
  assert.ok(report);
  const shiftReport = report.shifts.find(({ shiftNumber }) => shiftNumber === 1);
  assert.deepEqual(shiftReport?.products.find(({ productCode }) => productCode === bread)?.latestStock, handoverStock);
  const finalStock = closedDashboard.products.find(({ product }) => product.code === bread)?.latestStock;
  assert.deepEqual(report.products.find(({ productCode }) => productCode === bread), {
    productCode: bread, name: "Unyil Cokelat", producedUnits: 100, dryingUnits: 9,
    latestStock: { physicalUnits: 4, carriedUnits: 0 },
  });
  assert.deepEqual(finalStock, { physicalUnits: 4, carriedUnits: 0 });
  assert.deepEqual(report.materials.find(({ materialCode }) => materialCode === "ADONAN"),
    { materialCode: "ADONAN", name: "Adonan dasar", receivedGrams: 200, usedGrams: 300 });
  assert.equal(report.batches.find(({ id }) => id === finalBatch.id)?.outputPackages, 3);
  const inventory = await api.get<InventoryData>("/inventory");
  assert.equal(inventory.movements.filter(({ kind }) => kind === "usage").length, 1);
  const doughMovement = inventory.movements.find(({ kind }) => kind === "usage");
  assert.equal((doughMovement?.beforeGrams ?? 0) - (doughMovement?.afterGrams ?? 0), 300);
}));

test("invalid or stale handovers and insufficient materials preserve shift, stock and queue", () => withBakery(async ({ api, pool }) => {
  const first = await start(api);
  const handover = submission(first, "handover", 2, 3);
  assert.equal((await api.request(`${shiftPath(first)}/end`, handover)).status, 400);
  const entry = { id: randomUUID(), productCode: bread, producedUnits: 10 };
  assert.equal((await api.request(`${shiftPath(first)}/production`, entry)).status, 201);
  assert.equal((await api.request(`${shiftPath(first)}/end`, submission(first, "handover", 2, 1))).status, 409);

  const latest = await api.dashboard();
  const before = (await api.get<InventoryData>("/inventory")).materials;
  const tooMuch = await materialsFor(api, (code, stock) => code === "ADONAN" ? stock + 1 : 1);
  assert.equal((await api.request(`${shiftPath(latest)}/end`, submission(latest, "closing", 2, 2, tooMuch))).status, 409);
  assert.equal((await api.dashboard()).shift?.ending, null);
  assert.deepEqual((await api.get<InventoryData>("/inventory")).materials, before);
  assert.deepEqual(await api.get<DryingBatch[]>("/drying"), []);
  assert.equal((await pool.query("SELECT 1 FROM shift_stock_counts")).rowCount, 0);
  assert.equal((await pool.query("SELECT 1 FROM daily_material_usage")).rowCount, 0);

  const valid = await materialsFor(api, () => 0);
  assert.equal((await api.request(`${shiftPath(latest)}/end`, submission(latest, "closing", 0, 0, valid))).status, 200);
  assert.deepEqual(await api.get<DryingBatch[]>("/drying"), []);
  assert.equal((await api.request(`${shiftPath(latest)}/production`, { ...entry, id: randomUUID() })).status, 409);
}));

test("a second bakery has independent production, catalog, materials, batches and reports", () => withBakery(async ({ api, base, pool }) => {
  const first = await start(api);
  assert.equal((await api.request(`${shiftPath(first)}/end`, submission(first, "handover", 4, 4))).status, 200);
  const [batch] = await api.get<DryingBatch[]>("/drying");
  const password = randomUUID();
  const signup = await globalThis.fetch(`${base}/session/register`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Bakery Dua", email: " Staf@example.test ", password }),
  });
  assert.equal(signup.status, 201, await signup.clone().text());
  assert.deepEqual(signup.headers.getSetCookie(), []);
  await pool.query("UPDATE bakeries SET operation_mode = 'shift' WHERE id = (SELECT bakery_id FROM workspace_accounts WHERE email = $1)", ["staf@example.test"]);
  const login = await globalThis.fetch(`${base}/session/login`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: " STAF@example.test ", password }),
  });
  assert.equal(login.status, 200, await login.clone().text());
  const other = apiClient(base, login.headers.getSetCookie()[0].split(";")[0]);
  assert.deepEqual((await other.dashboard()).products, []);
  assert.deepEqual((await other.get<InventoryData>("/inventory")).materials, []);
  assert.deepEqual(await other.get<ProductionReport>("/reports"), { dates: [], day: null });
  assert.equal((await other.request(`/drying/${batch.id}/confirm`, { outputPackages: 4 })).status, 404);
  assert.equal((await other.request(`${shiftPath(first)}/end`, submission(first, "handover", 4, 1))).status, 404);

  const product = { code: bread, name: "Roti Toko Dua", kind: "Manis", variety: "" };
  assert.equal((await other.request("/catalog", product)).status, 201);
  assert.equal((await other.request("/inventory/materials", { code: "ADONAN", name: "Tepung", stockGrams: 50 })).status, 201);
  const second = await start(other);
  assert.equal(second.products[0].product.name, product.name);
  const entry = { id: randomUUID(), productCode: bread, producedUnits: 8 };
  const requests = await Promise.all([other.request(`${shiftPath(second)}/production`, entry), other.request(`${shiftPath(second)}/production`, entry)]);
  assert.deepEqual(requests.map(({ status }) => status).sort(), [200, 201]);
  assert.equal((await other.dashboard()).products[0].producedUnits, 8);
  assert.equal((await api.dashboard()).products.find(({ product: item }) => item.code === bread)?.producedUnits, 0);
}));

test("raw material receipt retries and stock corrections preserve the audit trail", () => withBakery(async ({ api }) => {
  const original = (await api.get<InventoryData>("/inventory")).materials.find(({ code }) => code === "ADONAN");
  assert.ok(original);
  const receipt = { id: randomUUID(), materialCode: "ADONAN", kind: "receipt", grams: 150, note: "Penerimaan" };
  for (let attempt = 0; attempt < 2; attempt += 1) {
    assert.equal((await api.request("/inventory/adjustments", receipt)).status, 200);
  }
  const correction = { id: randomUUID(), materialCode: "ADONAN", kind: "correction", grams: 500, note: "Hitungan fisik" };
  assert.equal((await api.request("/inventory/adjustments", { ...correction, expectedGrams: original.stockGrams })).status, 409);
  assert.equal((await api.request("/inventory/adjustments", { ...correction, expectedGrams: original.stockGrams + 150 })).status, 200);
  const inventory = await api.get<InventoryData>("/inventory");
  assert.equal(inventory.materials.find(({ code }) => code === "ADONAN")?.stockGrams, 500);
  assert.equal(inventory.movements.length, 2);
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
  const [old] = await api.get<DryingBatch[]>("/drying");
  assert.equal(old.outputPieces, 6);
  assert.equal(old.outputPackages, null);
  assert.equal((await api.dashboard()).pendingBatches, 0);
  assert.equal((await api.request("/drying/old-olah/confirm", { outputPackages: 1 })).status, 404);
  const report = (await api.get<ProductionReport>("/reports?date=2025-01-01")).day;
  assert.equal(report?.products[0].producedUnits, 12);
  assert.equal(report?.batches[0].outputPieces, 6);
}));

test("a new account starts with an empty catalog and sets up its own forecasting history", () => withBakery(async ({ base }) => {
  const anonymous = apiClient(base, "");
  const credentials = { email: "new@example.test", password: randomUUID() };
  const registration = await expectStatus(anonymous, "/session/register", 201, { ...credentials, name: "Bakery Baru" });
  assert.deepEqual(registration.headers.getSetCookie(), []);
  assert.deepEqual(await registration.json(), { email: credentials.email });
  await expectStatus(anonymous, "/forecast", 401);
  const login = await expectStatus(anonymous, "/session/login", 200, credentials);
  const account = apiClient(base, login.headers.getSetCookie()[0].split(";")[0]);
  assert.deepEqual((await account.get<PlanningCatalogData>("/catalog")).products, []);
  const dashboard = await account.get<DashboardData>("/dashboard");
  assert.deepEqual(dashboard.setup, { trayCapacity: null, hasMaterials: false, hasRecipes: false });
  assert.equal(nextDailyAction(dashboard).path, "/pengaturan");
  assert.ok(dashboard.businessDate);
  await expectStatus(account, "/shifts/start", 404, {});
  await expectStatus(account, "/profile", 200, {
    name: "Bakery Pagi", timezone: "Asia/Jakarta", openingTime: "07:00", closingTime: "16:00", trayCapacity: 6,
  }, "PUT");
  await expectStatus(account, "/inventory/materials", 201, { code: "TEPUNG", name: "Tepung", stockGrams: 8000, costPerKgIdr: 12000 });
  await expectStatus(account, "/catalog", 201, {
    code: bread, name: "Roti Toko Baru", kind: "Manis", variety: "", unitsPerTray: 12,
    openingUnits: 3, openingCostIdr: 500, recipe: [{ materialCode: "TEPUNG", gramsPerTray: 400 }],
  });
  await expectStatus(account, `/catalog/${bread}`, 200, {
    name: "Roti Pagi", kind: "Manis", variety: "", unitsPerTray: 12, openingUnits: 0, recipe: [],
  }, "PUT");
  const updatedBread = (await account.get<PlanningCatalogData>("/catalog")).products.find(({ code }) => code === bread);
  assert.equal(updatedBread?.name, "Roti Pagi");
  assert.deepEqual(updatedBread?.recipe, []);
  const dayPath = `/operation-days/${dashboard.businessDate}`;
  const current = await account.get<OperationDay>("/operation-days/current");
  assert.equal(current.products[0].openingUnits, 3);
  await expectStatus(account, `${dayPath}/morning`, 200, { counts: [{ productCode: bread, units: 3 }] });
  assert.equal(nextDailyAction(await account.get<DashboardData>("/dashboard")).path, "/perkiraan");
  const history: DemandRecord[] = [71, 74, 77, 80, 83, 86, 89].map((soldUnits, index) => ({
    businessDate: `2024-11-${String(index * 2 + 1).padStart(2, "0")}`, soldUnits, stockout: false, unmetUnits: null,
  }));
  history[0] = { ...history[0], stockout: true, unmetUnits: null };
  history[1] = { ...history[1], soldUnits: 70, stockout: true, unmetUnits: 4 };
  history[2] = { ...history[2], stockout: true, unmetUnits: 0 };
  await expectStatus(account, `${dayPath}/history`, 400, { productCode: bread, history: [history[0], history[0]] });
  await expectStatus(account, `${dayPath}/history`, 400, {
    productCode: bread, history: [{ ...history[0], businessDate: dashboard.businessDate }],
  });
  await expectStatus(account, `${dayPath}/history`, 200, { productCode: bread, history: history.slice(0, 6) });
  await expectStatus(account, `${dayPath}/forecast`, 200, { productCode: bread, units: 100 });
  assert.equal((await account.get<ForecastDay>("/forecast")).products[0].estimateUnits, 100);
  await expectStatus(account, `${dayPath}/history`, 200, { productCode: bread, history: history.slice(6) });
  const [forecast] = (await account.get<ForecastDay>("/forecast")).products;
  assert.equal(forecast.wma, 83);
  assert.equal(forecast.sma, 80);
  assert.equal(nextDailyAction(await account.get<DashboardData>("/dashboard")).path, "/rencana-produksi");
  assert.deepEqual(forecast.history.slice(0, 3).map(({ incomplete, unmetUnits }) => [incomplete, unmetUnits]),
    [[true, null], [false, 4], [false, 0]]);
}));

test("demo completes staged production, FIFO sales, four closing allocations, and stocked outputs", () => withBakery(async ({ api, pool }) => {
  const demo = await api.get<DashboardData>("/dashboard");
  assert.ok(demo.businessDate);
  assert.equal(nextDailyAction(demo).path, "/stok-pagi");
  const { businessDate } = demo;
  const dayPath = `/operation-days/${businessDate}`;
  const forecast = (await api.get<ForecastDay>("/forecast")).products.find(({ code }) => code === bread);
  assert.equal(forecast?.wma, 83);
  assert.equal(forecast?.sma, 80);
  const sale = { id: randomUUID(), productCode: bread, units: 5 };
  await expectStatus(api, `${dayPath}/sales`, 409, sale);
  await expectStatus(api, `${dayPath}/morning`, 200, {
    counts: [{ productCode: bread, units: 4 }, { productCode: cheese, units: 8 }],
  });
  await expectStatus(api, "/inventory/adjustments", 200, {
    id: randomUUID(), materialCode: "ADONAN", kind: "correction", grams: 600, expectedGrams: 20000, note: "Hasil hitung fisik",
  });
  const plan = { productCode: bread, trays: 2, previousTrays: null, usedTrays: 0 };
  await expectStatus(api, `${dayPath}/production-draft`, 409, { selections: [{ ...plan, trays: 13 }], acknowledgeShortage: true });
  await expectStatus(api, `${dayPath}/production-draft`, 409, { selections: [plan], acknowledgeShortage: false });
  await expectStatus(api, `${dayPath}/production-draft`, 200, { selections: [plan], acknowledgeShortage: true });
  assert.equal(nextDailyAction(await api.get<DashboardData>("/dashboard")).path, "/produksi");
  const stage = { id: randomUUID(), productCode: bread, trays: 1, units: 12, usage: { ADONAN: 100, COKELAT: 20 } };
  await expectStatus(api, `${dayPath}/production-stage`, 409, { ...stage, usage: { ADONAN: 100, COKELAT: 3501 } });
  assert.equal((await api.get<InventoryData>("/inventory")).materials.find(({ code }) => code === "ADONAN")?.stockGrams, 600);
  assert.deepEqual((await api.get<ProductionDay>("/production")).stages, []);
  await Promise.all([expectStatus(api, `${dayPath}/production-stage`, 200, stage), expectStatus(api, `${dayPath}/production-stage`, 200, stage)]);
  await expectStatus(api, "/inventory/materials/ADONAN/price", 200, { costPerKgIdr: 30000 }, "PUT");
  const stageTwo = { ...stage, id: randomUUID() };
  await expectStatus(api, `${dayPath}/production-stage`, 200, stageTwo);
  assert.equal((await api.get<DashboardData>("/dashboard")).workflow.remainingTrays, 0);
  await expectStatus(api, `${dayPath}/sales`, 200, sale);
  const sourcePath = `${dayPath}/sale-sources/${bread}`;
  const sources = await api.get<SaleSources>(sourcePath);
  const openingLot = sources.lots.find(({ source }) => source === "opening");
  assert.ok(openingLot);
  assert.equal(sources.lots.find(({ id }) => id === stage.id)?.unitCostIdr, 333);
  assert.equal(sources.lots.find(({ id }) => id === stageTwo.id)?.unitCostIdr, 375);
  const savedLots = await pool.query(
    `SELECT id, unit_cost_idr FROM bread_lots WHERE bakery_id = $1 AND business_date = $2
      AND product_code = $3 AND source = 'production' ORDER BY unit_cost_idr`, [planningBakery, businessDate, bread],
  );
  assert.deepEqual(savedLots.rows, [{ id: stage.id, unit_cost_idr: 333 }, { id: stageTwo.id, unit_cost_idr: 375 }]);
  assert.deepEqual(Object.fromEntries(sources.sales[0].portions.map(({ lotId, units }) => [lotId, units])),
    { [openingLot.id]: 4, [stage.id]: 1 });
  await expectStatus(api, `${sourcePath}/${sale.id}`, 200, { portions: [{ lotId: stageTwo.id, units: 5 }] }, "PUT");
  const corrected = await pool.query(
    "SELECT lot_id, units FROM sale_lot_sources WHERE bakery_id = $1 AND sale_id = $2", [planningBakery, sale.id],
  );
  assert.deepEqual(corrected.rows, [{ lot_id: stageTwo.id, units: 5 }]);
  assert.equal((await api.get<OperationDay>("/operation-days/current")).products[0].availableUnits, 23);

  const allocations = [
    { productCode: bread, targetCode: "OLH-KRG", allocation: { stored: 5, processed: 14, redirected: 2, discarded: 2 } },
    { productCode: cheese, targetCode: "OLH-PDG", allocation: { stored: 0, processed: 8, redirected: 0, discarded: 0 } },
  ];
  await expectStatus(api, `/closing/${businessDate}`, 400, { selections: [{ ...allocations[0], targetCode: bread }, allocations[1]] });
  await expectStatus(api, `/closing/${businessDate}`, 200, { selections: allocations });
  await expectStatus(api, `/closing/${businessDate}`, 200, { selections: allocations });
  assert.equal(nextDailyAction(await api.get<DashboardData>("/dashboard")).path, "/laporan");
  const processed = await api.get<ProcessedStockData>("/drying");
  assert.deepEqual(processed.batches.map(({ unit, outputUnits }) => [unit, outputUnits]), [["porsi", null], ["bungkus", null]]);
  const dryBatch = processed.batches.find(({ unit }) => unit === "bungkus");
  assert.ok(dryBatch);
  await expectStatus(api, `/drying/${dryBatch.id}/confirm`, 200, { outputUnits: 3 });
  await expectStatus(api, `/drying/${dryBatch.id}/confirm`, 200, { outputUnits: 3 });
  await expectStatus(api, `/drying/${dryBatch.id}/confirm`, 409, { outputUnits: 4 });
  const exit = { id: randomUUID(), productCode: dryBatch.productCode, units: 1, kind: "sale" };
  await expectStatus(api, "/drying/exits", 201, exit);
  await expectStatus(api, "/drying/exits", 200, exit);
  await expectStatus(api, "/drying/exits", 409, { ...exit, id: randomUUID(), units: 3, kind: "other" });
  await expectStatus(api, "/drying/exits", 201, { ...exit, id: randomUUID(), kind: "other" });
  assert.equal((await api.get<ProcessedStockData>("/drying")).products.find(({ unit }) => unit === "bungkus")?.availableUnits, 1);
  const { report } = await api.get<ReportData>(`/reports/${businessDate}`);
  assert.ok(report?.day.closed);
  assert.equal(report.wasteCostIdr, 3584);
  const savedReport = await pool.query(
    `SELECT d.waste_cost_idr, b.output_units, b.output_unit FROM production_days d
      JOIN drying_batches b USING (bakery_id, business_date)
      WHERE d.bakery_id = $1 AND d.business_date = $2 AND b.id = $3`, [planningBakery, businessDate, dryBatch.id],
  );
  assert.deepEqual(savedReport.rows, [{ waste_cost_idr: report.wasteCostIdr, output_units: 3, output_unit: "bungkus" }]);
  assert.deepEqual(report.outcomes, { stored: 5, processed: 22, redirected: 2, discarded: 2 });
  assert.equal(report.processedExits[0].otherUnits, 1);
  assert.equal(report.day.materialUsage.find(({ code }) => code === "ADONAN")?.grams, 200);
  await expectStatus(api, `${dayPath}/next`, 200, {});
  const tomorrow = await api.get<OperationDay>("/operation-days/current");
  assert.equal(tomorrow.products[0].openingUnits, 5);
  assert.equal(tomorrow.products[0].morningConfirmed, false);
  assert.equal(nextDailyAction(await api.get<DashboardData>("/dashboard")).path, "/stok-pagi");
  assert.equal((await api.get<ProductionDay>("/production")).products[0].plan, null);
}, true));

async function prepareClosing(api: Api) {
  const { businessDate } = await api.get<OperationDay>("/operation-days/current");
  await expectStatus(api, `/operation-days/${businessDate}/morning`, 200, {
    counts: [{ productCode: bread, units: 4 }, { productCode: cheese, units: 8 }],
  });
  const selections: ClosingSelection[] = [
    { productCode: bread, targetCode: "OLH-KRG", allocation: { stored: 1, processed: 2, redirected: 0, discarded: 1 } },
    { productCode: cheese, targetCode: "OLH-KRG", allocation: { stored: 5, processed: 3, redirected: 0, discarded: 0 } },
  ];
  return { businessDate, closingPath: `/closing/${businessDate}`, selections };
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
  assert.equal(report?.wasteCostIdr, complete.wasteCostIdr);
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
  assert.equal((await api.get<ProcessedStockData>("/drying")).batches.length, 0);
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
  assert.deepEqual(report.processedBatches[0].inputs, [{ name: "Unyil Cokelat", units: 2 }, { name: "Unyil Keju", units: 3 }]);
}, true));

test("planning closing saves only the winning processing target in a race", () => withBakery(async ({ api }) => {
  const { closingPath, selections } = await prepareClosing(api);
  const alternatives = [selections, [{ ...selections[0], targetCode: "OLH-PDG" }, selections[1]]];
  const responses = await Promise.all(alternatives.map((choice) => api.request(closingPath, { selections: choice })));
  assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 409]);
  const winner = alternatives[responses.findIndex(({ status }) => status === 200)];
  const day = await api.get<ClosingData>("/closing");
  assert.deepEqual(day.items.map(({ product, allocation, targetCode }) => ({ productCode: product.code, allocation, targetCode })), winner);
  const { batches } = await api.get<ProcessedStockData>("/drying");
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
  assert.equal((await api.get<ProcessedStockData>("/drying")).batches.length, 1);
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
    assert.equal(report?.wasteCostIdr, wasteCostIdr);
    assert.equal(report?.outcomes.discarded, 1);
  }, true));
}

test("catalog distinguishes an empty recipe from incomplete lines and prevents changing the product family", () =>
  withBakery(async ({ api, pool }) => {
    const product = {
      code: "GULA", name: "Roti Gula", kind: "Manis", variety: "", unitsPerTray: 6,
      openingUnits: 2, openingCostIdr: 0, recipe: [],
    };
    const line = { materialCode: "ADONAN", gramsPerTray: 600 };
    for (const recipe of [[line, line], [{ ...line, gramsPerTray: 0 }], [{ ...line, materialCode: "UNKNOWN" }]]) {
      await expectStatus(api, "/catalog", 400, { ...product, recipe });
    }
    await expectStatus(api, "/catalog", 201, product);
    const { rows } = await pool.query(
      "SELECT opening_units, unit_cost_idr FROM daily_product_results WHERE bakery_id = $1 AND product_code = $2",
      [planningBakery, product.code],
    );
    assert.equal(rows[0].opening_units, 2);
    assert.equal(Number(rows[0].unit_cost_idr), 0);
    assert.notEqual(rows[0].unit_cost_idr, null);
    const processed = { ...product, kind: "Olahan", openingUnits: 0, stockUnit: "porsi" };
    await expectStatus(api, "/catalog/GULA", 409, processed, "PUT");
    await expectStatus(api, "/catalog", 400, { ...processed, code: "PORSI", recipe: [line] });
    await expectStatus(api, "/catalog/GULA", 200, { ...product, recipe: [line] }, "PUT");
    const catalog = await api.get<PlanningCatalogData>("/catalog");
    assert.deepEqual(catalog.products.find(({ code }) => code === "GULA")?.recipe, [line]);
  }, true));

async function planOneTray(api: Api) {
  const { businessDate } = await prepareClosing(api);
  const path = `/operation-days/${businessDate}`;
  const plan = { productCode: bread, trays: 1, previousTrays: null, usedTrays: 0 };
  await expectStatus(api, path + "/production-draft", 200, { selections: [plan], acknowledgeShortage: false });
  const stage = { productCode: bread, trays: 1, units: 12, usage: { ADONAN: 600, COKELAT: 120 } };
  return { businessDate, path, stage, plan };
}

test("competing stages cannot spend the same last tray or overwrite a new draft", () =>
  withBakery(async ({ api }) => {
    const { stage, plan, path } = await planOneTray(api);
    const endpoint = path + "/production-stage";
    const requests = [randomUUID(), randomUUID()].map(id => ({ ...stage, id }));
    const responses = await Promise.all(requests.map(request => api.request(endpoint, request)));
    assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
    const winner = requests[responses.findIndex(response => response.ok)];
    await expectStatus(api, endpoint, 200, winner);
    await expectStatus(api, endpoint, 409, { ...winner, units: 11 });
    const production = await api.get<ProductionDay>("/production");
    assert.equal(production.stages.length, 1);
    assert.equal(production.stages[0].units, 12);
    assert.equal(production.products.find(product => product.code === bread)?.plan?.usedTrays, 1);
    const draft = { selections: [{ ...plan, previousTrays: 1 }], acknowledgeShortage: false };
    await expectStatus(api, path + "/production-draft", 409, draft);
    await expectStatus(api, path + "/production-draft", 200, {
      ...draft, selections: [{ ...plan, previousTrays: 1, usedTrays: 1 }],
    });
    const inventory = await api.get<InventoryData>("/inventory");
    assert.equal(inventory.materials.find(material => material.code === "ADONAN")?.stockGrams, 19_400);
  }, true));

test("a failed stage rolls back lots, material usage and production before the same id succeeds", () =>
  withBakery(async ({ api, pool }) => {
    const { businessDate, stage, path } = await planOneTray(api);
    const request = { ...stage, id: randomUUID() };
    const before = await api.get<InventoryData>("/inventory");
    await pool.query("ALTER TABLE daily_product_results ADD CONSTRAINT reject_stage CHECK (produced_units = 0) NOT VALID");
    await assert.rejects(confirmProductionStage(pool, planningBakery, businessDate, request),
      { code: "23514", constraint: "reject_stage" });
    assert.deepEqual(await api.get<InventoryData>("/inventory"), before);
    assert.equal((await pool.query("SELECT 1 FROM bread_lots WHERE id = $1", [request.id])).rowCount, 0);
    assert.deepEqual((await api.get<ProductionDay>("/production")).stages, []);
    await pool.query("ALTER TABLE daily_product_results DROP CONSTRAINT reject_stage");
    await expectStatus(api, path + "/production-stage", 200, request);
  }, true));

test("only one concurrent physical count wins, including a zero count, and a replay adds no movement", () =>
  withBakery(async ({ api }) => {
    const endpoint = "/inventory/adjustments";
    const correction = { kind: "correction", materialCode: "ADONAN", expectedGrams: 20_000, note: "Hitung fisik" };
    const counts = [0, 50].map(grams => ({ ...correction, grams, id: randomUUID() }));
    await expectStatus(api, endpoint, 400, { ...counts[0], note: " " });
    const results = await Promise.all(counts.map(count => api.request(endpoint, count)));
    assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
    const winner = counts[results.findIndex(result => result.ok)];
    await expectStatus(api, endpoint, 200, winner);
    await expectStatus(api, endpoint, 409, { ...winner, grams: 10 });
    const receipt = { id: randomUUID(), kind: "receipt", materialCode: "ADONAN", grams: 500, note: "Pasar" };
    await Promise.all([expectStatus(api, endpoint, 200, receipt), expectStatus(api, endpoint, 200, receipt)]);
    const { materials, movements } = await api.get<InventoryData>("/inventory");
    assert.equal(materials.find(material => material.code === "ADONAN")?.stockGrams, winner.grams + 500);
    assert.equal(movements.filter(movement => movement.materialCode === "ADONAN").length, 2);
    await expectStatus(api, endpoint, 200, { ...counts[0], id: randomUUID(), expectedGrams: winner.grams + 500 });
  }, true));


test("invalid registration, profile changes and duplicate dates leave the account and forecasts unchanged", () =>
  withBakery(async ({ api, base }) => {
    const anonymous = apiClient(base, "");
    const account = { name: "Bakery", password: randomUUID(), email: "batas@example.test" };
    await expectStatus(anonymous, "/session/register", 400, { ...account, name: " " });
    await expectStatus(anonymous, "/session/register", 400, { ...account, password: "1234567" });
    await expectStatus(anonymous, "/session/register", 201, account);
    await expectStatus(anonymous, "/session/register", 409, account);
    const profile = await api.get<object>("/profile");
    await expectStatus(api, "/profile", 400, { ...profile, openingTime: "10:00", closingTime: "10:00" }, "PUT");
    await expectStatus(api, "/profile", 400, { ...profile, trayCapacity: 0 }, "PUT");
    assert.deepEqual(await api.get("/profile"), profile);
    const forecast = await api.get<ForecastDay>("/forecast");
    const row = { businessDate: "2024-11-05", soldUnits: 11, stockout: false, unmetUnits: null };
    for (const history of [[], [row, row], [{ ...row, unmetUnits: 1 }], [{ ...row, soldUnits: -1 }]]) {
      await expectStatus(api, `/operation-days/${forecast.businessDate}/history`, 400, { productCode: bread, history });
    }
    assert.deepEqual(await api.get("/forecast"), forecast);
  }, true));

test("invalid draft and stage inputs do not alter plans, inventory or sales", () =>
  withBakery(async ({ api }) => {
    const { path, plan, stage } = await planOneTray(api);
    const before = await api.get<ProductionDay>("/production");
    const inventory = await api.get<InventoryData>("/inventory");
    for (const selection of [{ ...plan, trays: -1 }, { ...plan, previousTrays: "1" }, { ...plan, usedTrays: 0.5 }]) {
      await expectStatus(api, path + "/production-draft", 400, { selections: [selection], acknowledgeShortage: false });
    }
    for (const input of [{ usage: [] }, { usage: {} }, { usage: { ADONAN: 0, COKELAT: 0 } },
      { trays: 0 }, { units: 13 }, { usage: { ADONAN: 0.5, COKELAT: 2 } }]) {
      await expectStatus(api, path + "/production-stage", 400, { ...stage, id: randomUUID(), ...input });
    }
    await expectStatus(api, path + "/sales", 400, { id: randomUUID(), productCode: bread, units: 0 });
    assert.deepEqual(await api.get("/production"), before);
    assert.deepEqual(await api.get("/inventory"), inventory);
  }, true));
