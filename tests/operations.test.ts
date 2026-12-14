import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";
import { Pool } from "pg";
import type { InventoryData } from "../shared/inventory";
import type { DryingBatch, MaterialUse, ProductionDashboard, ProductionReport, ShiftSubmission } from "../shared/shifts";
import { createApi } from "../server/api";
import { connectDatabase } from "../server/database";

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
}) => Promise<void>) {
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

test("a second bakery has independent production, catalog, materials, batches and reports", () => withBakery(async ({ api, base }) => {
  const first = await start(api);
  assert.equal((await api.request(`${shiftPath(first)}/end`, submission(first, "handover", 4, 4))).status, 200);
  const [batch] = await api.get<DryingBatch[]>("/drying");
  const password = randomUUID();
  const signup = await globalThis.fetch(`${base}/session/register`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Bakery Dua", email: " Staf@example.test ", password }),
  });
  assert.equal(signup.status, 200, await signup.clone().text());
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
