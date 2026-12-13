import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";
import { Pool } from "pg";
import type { ClosingData, ClosingSelection } from "../shared/closing";
import type { SaleSources } from "../shared/bread-stock";
import type { CatalogData, ProductInput } from "../shared/catalog";
import type { DashboardData, DryingData } from "../shared/contracts";
import type { ForecastDay } from "../shared/forecast";
import type { InventoryData, StockAdjustment } from "../shared/inventory";
import type { OperationDay } from "../shared/operations";
import { recommendAlternative, summarizePlan, type DraftSelection } from "../shared/planning";
import type { ProductionDay } from "../shared/production";
import type { ReportData } from "../shared/reports";
import { createApi } from "../server/api";
import { readClosing, saveClosing } from "../server/closing";
import { connectDatabase } from "../server/database";
import { adjustMaterialStock } from "../server/inventory";

async function withDemoDay(run: (context: {
  base: string;
  pool: Pool;
  post: (path: string, body: object) => Promise<Response>;
  fetch: typeof fetch;
}) => Promise<void>) {
  const admin = connectDatabase();
  const schemaName = `test_porsipas_${randomBytes(6).toString("hex")}`;
  await admin.query(`CREATE SCHEMA ${schemaName}`);
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    options: `-c search_path=${schemaName}`,
  });
  const app = express();
  app.use("/api", createApi(pool));
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const [schema, demo] = await Promise.all([
      readFile(new URL("../db/schema.sql", import.meta.url), "utf8"),
      readFile(new URL("../db/demo.sql", import.meta.url), "utf8"),
    ]);
    await pool.query(`${schema} ${demo}`);
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
    const demoSession = await globalThis.fetch(`${base}/session/demo`, { method: "POST" });
    assert.equal(demoSession.status, 200);
    const cookie = demoSession.headers.getSetCookie()[0].split(";")[0];
    const fetch: typeof globalThis.fetch = (url, init) => {
      const headers = new Headers(init?.headers);
      headers.set("Cookie", cookie);
      return globalThis.fetch(url, { ...init, headers });
    };
    const post = (path: string, body: object) => fetch(`${base}${path}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    await run({ base, pool, post, fetch });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.end();
    await admin.query(`DROP SCHEMA ${schemaName} CASCADE`);
    await admin.end();
  }
}

test(
  "closing a day prepares only the chosen bread and confirming twice keeps one stock entry",
  () => withDemoDay(async ({ base, pool, post, fetch }) => {
    const planResponse = await fetch(`${base}/dashboard`);
    assert.equal(planResponse.status, 200);
    const plan = await planResponse.json();
    assert.deepEqual(plan.products.map((p: { name: string; plannedUnits: number }) => [p.name, p.plannedUnits]), [
      ["Unyil Cokelat", 72], ["Unyil Keju", 60], ["Unyil Sosis", 48], ["Unyil Abon", 24],
    ]);

    const day: ClosingData = await (await fetch(`${base}/closing`)).json();
    const close = (selections: ClosingSelection[], date = day.businessDate) => post(`/closing/${date}`, { selections });
    const batchId = `olah-${day.businessDate}`;
    const confirm = (outputPieces: unknown, id = batchId) => post(`/drying/${id}/confirm`, { outputPieces });
    assert.equal(day.closed, false);
    assert.deepEqual(day.items.map((item) => item.remainingUnits), [4, 10, 0, 0]);

    // Upgrade from the original seed, which created an unconfirmed batch before closing existed.
    await pool.query(`
      INSERT INTO drying_batches (bakery_id, id, business_date, product_code)
      VALUES ('dapur-unyil', $1, $2, 'OLH-KRG')
    `, [batchId, day.businessDate]);
    await pool.query(`
      INSERT INTO drying_inputs (bakery_id, batch_id, product_code, input_units)
      VALUES ('dapur-unyil', $1, 'UNY-CKT', 2), ('dapur-unyil', $1, 'UNY-KJU', 8)
    `, [batchId]);
    assert.deepEqual(await (await fetch(`${base}/drying`)).json(), { batch: null, dryStockPieces: 0, pendingBatches: [] });
    assert.equal((await confirm(16)).status, 409);

    const selections = day.items.map(({ product }) => ({
      productCode: product.code, allocation: { stored: 0, processed: 0, redirected: 0, discarded: 0 },
    }));
    assert.equal((await close(selections, "2026-02-31")).status, 400);
    assert.equal((await close(selections)).status, 400);
    const afterRejection: ClosingData = await (await fetch(`${base}/closing`)).json();
    assert.equal(afterRejection.closed, false);
    assert.ok(afterRejection.items.every((item) => item.allocation === null));

    selections[0].allocation = { stored: 1, processed: 1, redirected: 1, discarded: 1 };
    selections[1].allocation = { stored: 2, processed: 7, redirected: 1, discarded: 0 };

    await pool.query(`
      INSERT INTO bakeries (id, name) VALUES ('bakery-lain', 'Bakery Lain');
      INSERT INTO products (bakery_id, code, name, kind, variety, photo_index, units_per_tray)
      SELECT 'bakery-lain', code, name, kind, variety, photo_index, units_per_tray
      FROM products WHERE bakery_id = 'dapur-unyil' AND code <> 'OLH-KRG';
      INSERT INTO production_days (bakery_id, business_date)
      SELECT 'bakery-lain', business_date FROM production_days WHERE bakery_id = 'dapur-unyil';
      INSERT INTO daily_product_results (
        bakery_id, business_date, product_code, morning_units, produced_units, sold_units, morning_confirmed_at
      )
      SELECT 'bakery-lain', business_date, product_code, morning_units, produced_units, sold_units, morning_confirmed_at
      FROM daily_product_results WHERE bakery_id = 'dapur-unyil';
    `);
    // A missing output product fails batch creation after the closing quantities are written.
    await assert.rejects(saveClosing(pool, "bakery-lain", day.businessDate, selections), { code: "23503" });
    const otherBefore = await readClosing(pool, "bakery-lain");
    assert.equal(otherBefore?.closed, false);
    assert.ok(otherBefore.items.every((item) => item.allocation === null));

    for (const response of await Promise.all([close(selections), close(selections)])) {
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { processedUnits: 8 });
    }
    const closed: ClosingData = await (await fetch(`${base}/closing`)).json();
    assert.equal(closed.closed, true);
    assert.deepEqual(closed.items.map(({ allocation }) => allocation), selections.map(({ allocation }) => allocation));
    assert.deepEqual(await readClosing(pool, "bakery-lain"), otherBefore);
    const before: DryingData = await (await fetch(`${base}/drying`)).json();
    assert.equal(before.dryStockPieces, 0);
    assert.ok(before.batch);
    assert.deepEqual(before.batch.sources.map(({ code, inputUnits }) => [code, inputUnits]), [["UNY-CKT", 1], ["UNY-KJU", 7]]);
    assert.equal(before.batch.discardedUnits, 1);
    assert.equal(before.batch.wasteCostIdr, 2000);
    selections[0].allocation = { stored: 2, processed: 0, redirected: 1, discarded: 1 };
    assert.equal((await close(selections)).status, 409);

    for (const invalid of [-1, 1.5, "16", null, 1_000_001]) {
      assert.equal((await confirm(invalid)).status, 400);
    }
    assert.equal((await confirm(16, "unknown")).status, 404);
    const results = await Promise.all([confirm(16), confirm(16)]);
    for (const response of results) {
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { outputPieces: 16, dryStockPieces: 16 });
    }
    assert.equal((await confirm(17)).status, 409);
    const after = await (await fetch(`${base}/drying`)).json();
    assert.equal(after.batch.outputPieces, 16);
    assert.equal(after.dryStockPieces, 16);
    assert.ok(after.batch.confirmedAt);
    assert.equal((await (await fetch(`${base}/dashboard`)).json()).dryStockPieces, 16);

    await pool.query(`
      INSERT INTO production_days (bakery_id, business_date)
      VALUES ('dapur-unyil', '2026-12-13'), ('dapur-unyil', '2026-12-14');
      INSERT INTO daily_product_results (
        bakery_id, business_date, product_code, morning_units, produced_units, sold_units, morning_confirmed_at
      )
      VALUES ('dapur-unyil', '2026-12-13', 'UNY-CKT', 0, 2, 0, now()),
             ('dapur-unyil', '2026-12-14', 'UNY-CKT', 0, 2, 0, now());
      INSERT INTO drying_batches (bakery_id, id, business_date, product_code)
      VALUES ('dapur-unyil', 'olah-2026-12-13', '2026-12-13', 'OLH-KRG');
      INSERT INTO drying_inputs (bakery_id, batch_id, product_code, input_units)
      VALUES ('dapur-unyil', 'olah-2026-12-13', 'UNY-CKT', 2);
    `);
    assert.equal((await close([{
      productCode: "UNY-CKT", allocation: { stored: 1, processed: 0, redirected: 0, discarded: 1 },
    }], "2026-12-13")).status, 200);
    assert.equal((await confirm(0, "olah-2026-12-13")).status, 409);
    assert.equal((await (await fetch(`${base}/drying`)).json()).batch.id, batchId);

    assert.equal((await close([{
      productCode: "UNY-CKT", allocation: { stored: 0, processed: 1, redirected: 0, discarded: 1 },
    }], "2026-12-14")).status, 200);
    const failedYield = await confirm(0, "olah-2026-12-14");
    assert.equal(failedYield.status, 200);
    assert.deepEqual(await failedYield.json(), { outputPieces: 0, dryStockPieces: 16 });
    assert.equal((await (await fetch(`${base}/drying`)).json()).batch.wasteCostIdr, null);
  }),
);

test(
  "saved bread must pass a new morning check and sales update closing without overselling",
  () => withDemoDay(async ({ base, pool, post, fetch }) => {
    const current = async (): Promise<OperationDay> => (await fetch(`${base}/operation-days/current`)).json();
    const closing = async (): Promise<ClosingData> => (await fetch(`${base}/closing`)).json();
    const first = await current();
    const next = () => post(`/operation-days/${first.businessDate}/next`, {});
    assert.equal((await next()).status, 409);
    const closingSelections = (day: ClosingData, stored: number[], processed: number[]) =>
      day.items.map(({ product, remainingUnits }, index) => ({
        productCode: product.code,
        allocation: {
          stored: stored[index], processed: processed[index], redirected: 0,
          discarded: remainingUnits - stored[index] - processed[index],
        },
      }));
    const settle = (day: ClosingData, stored: number[], processed: number[]) =>
      post(`/closing/${day.businessDate}`, { selections: closingSelections(day, stored, processed) });
    assert.equal((await settle(await closing(), [2, 2, 0, 0], [2, 8, 0, 0])).status, 200);
    for (const response of await Promise.all([next(), next()])) assert.equal(response.status, 200);

    const second = await current();
    assert.equal(second.businessDate, "2026-12-13");
    assert.deepEqual(second.products.map(({ openingUnits, availableUnits }) => [openingUnits, availableUnits]), [[2, 0], [2, 0], [0, 0], [0, 0], [0, 0]]);
    const baseDay = `/operation-days/${second.businessDate}`;
    const sale = { productCode: "UNY-CKT", id: randomUUID(), units: 1 };
    const stockout = (unmetUnits: number | null) => post(`${baseDay}/stockout`, { productCode: sale.productCode, unmetUnits });
    assert.equal((await post(`${baseDay}/sales`, sale)).status, 409);
    assert.equal((await settle(await closing(), [0, 0, 0, 0, 0], [0, 0, 0, 0, 0])).status, 409);

    const counts = second.products.map(({ code, openingUnits }) => ({ productCode: code, units: openingUnits }));
    counts[0].units = 3;
    assert.equal((await post(`${baseDay}/morning`, { counts })).status, 400);
    assert.ok((await current()).products.every((product) => !product.morningConfirmed));
    counts[0].units = 1;
    assert.equal((await post(`${baseDay}/morning`, { counts })).status, 200);
    assert.equal((await stockout(0)).status, 409);
    assert.equal((await post(`${baseDay}/sales`, { ...sale, units: 2 })).status, 409);

    const competitor = { ...sale, id: randomUUID() };
    const responses = await Promise.all([sale, competitor].map((entry) => post(`${baseDay}/sales`, entry)));
    assert.deepEqual(responses.map(({ status }) => status).sort(), [200, 409]);
    const recorded = responses[0].ok ? sale : competitor;
    assert.equal((await post(`${baseDay}/sales`, recorded)).status, 200);
    assert.equal((await post(`${baseDay}/sales`, { ...recorded, units: 2 })).status, 409);
    assert.equal((await pool.query("SELECT 1 FROM sale_entries")).rowCount, 1);
    const sold = (await current()).products[0];
    assert.deepEqual([sold.soldUnits, sold.availableUnits, sold.stockout, sold.unmetUnits], [1, 0, true, null]);
    assert.equal((await stockout(0)).status, 200);
    assert.equal((await current()).products[0].unmetUnits, 0);
    assert.equal((await stockout(null)).status, 200);
    assert.equal((await current()).products[0].unmetUnits, null);
    assert.equal((await stockout(3)).status, 200);

    const summary: DashboardData = await (await fetch(`${base}/dashboard`)).json();
    assert.deepEqual([summary.morningUnits, summary.soldUnits, summary.availableUnits], [3, 1, 2]);
    const endOfDay = await closing();
    assert.deepEqual(endOfDay.items.map(({ remainingUnits }) => remainingUnits), [0, 2, 0, 0, 0]);
    assert.equal((await settle(endOfDay, [0, 0, 0, 0, 0], [0, 2, 0, 0, 0])).status, 200);
    assert.equal((await post(`${baseDay}/sales`, { ...sale, id: randomUUID(), productCode: "UNY-KJU" })).status, 409);
    assert.equal((await stockout(0)).status, 409);
    assert.equal((await current()).products[0].unmetUnits, 3);

    const olderBatch: DryingData = await (await fetch(`${base}/drying?batch=olah-${first.businessDate}`)).json();
    assert.equal(olderBatch.batch?.businessDate, first.businessDate);
    assert.deepEqual(olderBatch.pendingBatches.map(({ businessDate }) => businessDate), [first.businessDate, second.businessDate]);
  }),
);

test(
  "production stages atomically consume materials and add sellable bread until the plan is closed",
  () => withDemoDay(async ({ base, pool, post, fetch }) => {
    const production = async (): Promise<ProductionDay> => (await fetch(`${base}/production`)).json();
    const demo = await production();
    assert.equal(demo.products[0].plan?.usedTrays, 6);
    const closing: ClosingData = await (await fetch(`${base}/closing`)).json();
    const selections = closing.items.map(({ product, remainingUnits }) => ({
      productCode: product.code,
      allocation: { stored: 0, processed: 0, redirected: remainingUnits, discarded: 0 },
    }));
    assert.equal((await post(`/closing/${demo.businessDate}`, { selections })).status, 200);
    assert.equal((await post(`/operation-days/${demo.businessDate}/next`, {})).status, 200);
    const fresh = await production();
    const day = `/operation-days/${fresh.businessDate}`;
    const productCode = "UNY-CKT";
    const draft = { productCode, trays: 3 };
    assert.equal((await post(`${day}/production-plan`, draft)).status, 409);
    assert.equal((await post(`${day}/morning`, {
      counts: fresh.products.map(({ code }) => ({ productCode: code, units: 0 })),
    })).status, 200);
    assert.equal((await post(`${day}/production-plan`, draft)).status, 200);
    assert.equal((await production()).products[0].availableUnits, 0);

    const first = { id: randomUUID(), productCode, trays: 1, units: 12, usage: { ADONAN: 600, COKELAT: 120 } };
    const stage = (payload: typeof first) => post(`${day}/production-stage`, payload);
    assert.equal((await stage({ ...first, units: 13 })).status, 400);
    assert.equal((await stage({ ...first, usage: { ADONAN: 24_001, COKELAT: 120 } })).status, 409);
    const untouched = await production();
    assert.equal(untouched.stages.length, 0);
    assert.equal(untouched.products[0].materials.find(({ code }) => code === "ADONAN")?.stockGrams, 24_000);

    for (const response of await Promise.all([stage(first), stage(first)])) assert.equal(response.status, 200);
    assert.equal((await stage({ ...first, units: 11 })).status, 409);
    assert.equal((await post(`${day}/sales`, { id: randomUUID(), productCode, units: 2 })).status, 200);

    const next = { ...first, id: randomUUID(), units: 8 };
    assert.equal((await stage(next)).status, 200);
    const current = await production();
    assert.equal(current.stages.length, 2);
    assert.deepEqual([
      current.products[0].producedUnits, current.products[0].availableUnits, current.products[0].plan?.usedTrays,
    ], [20, 18, 2]);
    assert.equal(current.products[0].materials.find(({ code }) => code === "ADONAN")?.stockGrams, 22_800);
    const cost = await pool.query("SELECT material_cost_idr::int AS cost, material_usage FROM production_stages WHERE id = $1", [first.id]);
    assert.equal(cost.rows[0].cost, 24_000);
    assert.equal(cost.rows[0].material_usage.find(({ code }: { code: string }) => code === "COKELAT").costPerKgIdr, 75_000);

    assert.equal((await post(`${day}/production-close`, { productCode })).status, 200);
    assert.equal((await stage({ ...first, id: randomUUID() })).status, 409);
    assert.equal((await stage(first)).status, 200);
    const end = await production();
    assert.equal(end.products[0].plan?.closed, true);
    assert.equal(end.products[0].availableUnits, 18);
    const closingAfter: ClosingData = await (await fetch(`${base}/closing`)).json();
    assert.equal(closingAfter.items[0].remainingUnits, 18);
    assert.equal(closingAfter.items[0].unitCostIdr, null);
  }),
);

test(
  "forecast uses seven closed product records and preserves unknown, zero and manual demand",
  () => withDemoDay(async ({ base, pool, post, fetch }) => {
    const readForecast = async (): Promise<ForecastDay> => {
      const response = await fetch(`${base}/forecast`);
      assert.equal(response.status, 200);
      return response.json();
    };
    const { products, businessDate } = await readForecast();
    const [chocolate, cheese, sausage] = products;
    assert.deepEqual([chocolate.wma, chocolate.sma, chocolate.estimateUnits], [83, 80, 83]);
    assert.deepEqual(chocolate.history.map(({ weight }) => weight), [1, 2, 3, 4, 5, 6, 7]);
    assert.equal(cheese.history.length, 4);
    assert.equal(cheese.wma, null);
    assert.equal(cheese.estimateUnits, 62);
    assert.equal(sausage.history.length, 0);

    const save = (productCode: string, units: number) => post(`/operation-days/${businessDate}/forecast`, { productCode, units });
    assert.equal((await save(chocolate.code, 99)).status, 409);
    assert.equal((await save(cheese.code, 1.5)).status, 400);
    assert.equal((await save(cheese.code, 0)).status, 200);
    assert.equal((await readForecast()).products[1].estimateUnits, 0);
    const dashboard: DashboardData = await (await fetch(`${base}/dashboard`)).json();
    assert.equal(dashboard.products[1].forecastUnits, 0);
    const plan: ProductionDay = await (await fetch(`${base}/production`)).json();
    assert.equal(plan.products[1].forecastUnits, 0);

    await pool.query(`
      INSERT INTO production_days (bakery_id, business_date, closed_at)
      VALUES ('dapur-unyil', '2026-12-03', now());
      INSERT INTO daily_product_results (
        bakery_id, business_date, product_code, morning_units, produced_units, sold_units, morning_confirmed_at
      ) VALUES
        ('dapur-unyil', '2026-12-03', 'UNY-CKT', 0, 999, 999, now()),
        ('dapur-unyil', '2026-12-05', 'UNY-KJU', 2, 0, 0, now()),
        ('dapur-unyil', '2026-12-07', 'UNY-KJU', 0, 0, 0, now()),
        ('dapur-unyil', '2026-12-10', 'UNY-KJU', 0, 4, 0, NULL);
      UPDATE daily_product_results SET stockout_at = now(),
        unmet_units = CASE business_date WHEN '2026-12-07' THEN 3 WHEN '2026-12-08' THEN 0 END
      WHERE bakery_id = 'dapur-unyil' AND product_code = 'UNY-CKT'
        AND business_date BETWEEN '2026-12-06' AND '2026-12-08';
    `);
    const updated = await readForecast();
    assert.equal(updated.products[0].history[0].businessDate, "2026-12-05");
    assert.deepEqual(updated.products[0].history.slice(1, 4).map(({ demandUnits, unmetUnits, incomplete }) =>
      [demandUnits, unmetUnits, incomplete]), [[74, null, true], [80, 3, false], [80, 0, false]]);
    assert.equal(updated.products[0].wma, (83 * 28 + 3 * 3) / 28);
    assert.deepEqual(updated.products[1].history.map(({ businessDate }) => businessDate), [
      "2026-12-05", "2026-12-06", "2026-12-08", "2026-12-09", "2026-12-11",
    ]);
    assert.equal(updated.products[1].history[0].demandUnits, 0);
  }),
);

test(
  "shared shortages need confirmation to save a draft and the alternative preserves completed trays",
  () => withDemoDay(async ({ base, pool, post, fetch }) => {
    const read = async (): Promise<ProductionDay> => (await fetch(`${base}/production`)).json();
    await pool.query("UPDATE materials SET stock_grams = 600 WHERE bakery_id = 'dapur-unyil' AND code = 'ADONAN'");
    await pool.query(`UPDATE daily_product_results SET manual_forecast_units = 72
      WHERE bakery_id = 'dapur-unyil' AND business_date = '2026-12-12' AND product_code = 'UNY-KJU'`);
    const day = await read();
    const path = `/operation-days/${day.businessDate}/production-draft`;
    const choose = (state: ProductionDay, selection: Record<string, number>): DraftSelection[] =>
      state.products.filter(({ code }) => Object.hasOwn(selection, code)).map(({ code, plan }) =>
        ({ productCode: code, trays: selection[code], previousTrays: plan?.plannedTrays ?? null, usedTrays: plan?.usedTrays ?? 0 }));
    const draft = { "UNY-CKT": 1, "UNY-KJU": 1 };
    const original = choose(day, draft);
    const submit = (selections: DraftSelection[], acknowledgeShortage = false) => post(path, { selections, acknowledgeShortage });
    assert.equal(summarizePlan(day, draft).materials.find(({ code }) => code === "ADONAN")?.shortageGrams, 600);
    assert.equal((await submit(original)).status, 409);
    assert.equal((await submit(choose(day, { "UNY-CKT": 4 }), true)).status, 409);
    assert.equal((await submit(original, true)).status, 200);
    const saved = await read();
    const [chocolate, cheese] = saved.products;
    assert.deepEqual([chocolate.plan?.plannedTrays, chocolate.plan?.usedTrays, chocolate.availableUnits], [7, 6, 4]);
    assert.deepEqual([cheese.plan?.plannedTrays, cheese.plan?.usedTrays, cheese.availableUnits], [6, 5, 10]);
    assert.equal(cheese.materials.find(({ code }) => code === "ADONAN")?.stockGrams, 600);
    assert.equal(saved.stages.length, 0);
    const alternative = recommendAlternative(saved);
    assert.ok(alternative);
    assert.equal(alternative.selection["UNY-CKT"], 0);
    assert.equal(alternative.selection["UNY-KJU"], 1);
    assert.equal((await submit(choose(saved, alternative.selection))).status, 200);
    assert.equal((await read()).products[0].plan?.plannedTrays, 6);
  }),
);

test(
  "receipts and corrections update live recipe stock, reject stale edits and record each change once",
  () => withDemoDay(async ({ base, pool, post, fetch }) => {
    const inventory = async (): Promise<InventoryData> => (await fetch(`${base}/inventory`)).json();
    const production = async (): Promise<ProductionDay> => (await fetch(`${base}/production`)).json();
    const submit = (adjustment: StockAdjustment) => post("/inventory/adjustments", adjustment);
    const materialCode = "ADONAN";
    const correct = (expectedGrams: number, grams: number, note = "Hitung fisik"): StockAdjustment =>
      ({ id: randomUUID(), kind: "correction", materialCode, expectedGrams, grams, note });
    const stock = (data: InventoryData) => data.materials.find(({ code }) => code === materialCode)?.stockGrams;
    await pool.query(`
      INSERT INTO bakeries (id, name) VALUES ('lain', 'Bakery Lain');
      INSERT INTO materials (bakery_id, code, name, stock_grams, cost_per_kg_idr)
      VALUES ('lain', 'ADONAN', 'Adonan bakery lain', 990, 25000);
    `);
    const draft = { "UNY-CKT": 1, "UNY-KJU": 1 };
    const ranges = await production();
    const selections = ranges.products.filter(({ code }) => Object.hasOwn(draft, code)).map(({ code, plan }) => ({
      productCode: code, trays: 1, previousTrays: plan?.plannedTrays, usedTrays: plan?.usedTrays,
    }));
    const savePlan = () => post(`/operation-days/${ranges.businessDate}/production-draft`, { selections, acknowledgeShortage: false });

    assert.equal((await submit(correct(24_000, -1))).status, 400);
    assert.equal((await submit(correct(24_000, 600, "   "))).status, 400);
    assert.equal((await submit(correct(24_000, 600))).status, 200);
    assert.equal((await savePlan()).status, 409);
    assert.equal(summarizePlan(await production(), draft).materials.find(({ code }) => code === materialCode)?.shortageGrams, 600);

    const receipt: StockAdjustment = { id: randomUUID(), materialCode, kind: "receipt", grams: 600, note: "Kiriman pagi" };
    for (const response of await Promise.all([submit(receipt), submit(receipt)])) assert.equal(response.status, 200);
    assert.equal((await submit({ ...receipt, grams: 100 })).status, 409);
    const afterReceipt = await inventory();
    assert.equal(stock(afterReceipt), 1200);
    assert.deepEqual(afterReceipt.movements.map(({ kind, beforeGrams, afterGrams }) => [kind, beforeGrams, afterGrams]),
      [["receipt", 600, 1200], ["correction", 24_000, 600]]);
    assert.equal(afterReceipt.materials.some(({ name }) => name === "Adonan bakery lain"), false);
    assert.equal((await submit(correct(600, 0))).status, 409);
    assert.equal((await savePlan()).status, 200);

    assert.equal((await post(`/operation-days/${ranges.businessDate}/production-stage`, {
      id: randomUUID(), productCode: "UNY-CKT", trays: 1, units: 12, usage: { ADONAN: 600, COKELAT: 120 },
    })).status, 200);
    assert.equal((await submit(correct(1200, 0))).status, 409);
    assert.equal((await submit(correct(600, 0))).status, 200);
    assert.equal(stock(await inventory()), 0);
    assert.equal((await pool.query("SELECT stock_grams FROM materials WHERE bakery_id = 'lain'")).rows[0].stock_grams, 990);

    await pool.query("ALTER TABLE materials ADD CHECK (stock_grams <> 123)");
    await assert.rejects(adjustMaterialStock(pool, "dapur-unyil", { ...receipt, id: randomUUID(), grams: 123 }), { code: "23514" });
    const afterRollback = await inventory();
    assert.equal(stock(afterRollback), 0);
    assert.equal(afterRollback.movements.length, 3);
  }),
);

test("new bakery uses private catalog, recipe, FIFO corrections and historical reports", () =>
  withDemoDay(async ({ base, fetch }) => {
    assert.equal((await globalThis.fetch(`${base}/catalog`)).status, 401);
    const credentials = { email: "melati@example.test", password: "melati-bakery-test" };
    const sendAuth = (action: string, payload: object) =>
      globalThis.fetch(`${base}/session/${action}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
    const registration = await sendAuth("register", { ...credentials, name: "Toko Melati" });
    assert.equal(registration.status, 200);
    assert.equal((await sendAuth("login", { ...credentials, password: "salah" })).status, 401);
    assert.equal((await sendAuth("login", credentials)).status, 200);
    const cookie = registration.headers.getSetCookie()[0].split(";")[0];
    const request = (path: string, body?: object, method = "POST") => globalThis.fetch(`${base}${path}`, {
      method: body ? method : "GET",
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });

    const profile = { name: "Bakery Melati", trayCapacity: 12, timezone: "Asia/Makassar", openingTime: "07:00", closingTime: "17:30" };
    assert.equal((await request("/profile", profile, "PUT")).status, 200);
    assert.deepEqual(await (await request("/profile")).json(), profile);
    assert.equal((await request("/inventory/materials", { code: "TEPUNG", name: "Tepung", stockGrams: 1000, costPerKgIdr: 10_000 })).status, 201);
    const product: ProductInput = {
      code: "PDN", name: "Roti Pandan", kind: "Manis", variety: "Pandan",
      unitsPerTray: 3, openingUnits: 0, recipe: [{ materialCode: "TEPUNG", gramsPerTray: 100 }],
    };
    assert.equal((await request("/catalog", product)).status, 201);
    const catalog: CatalogData = await (await request("/catalog")).json();
    assert.deepEqual(catalog.products.map(({ code }) => code).sort(), ["OLH-KRG", "PDN"]);
    const demoCatalog: CatalogData = await (await fetch(`${base}/catalog`)).json();
    assert.ok(!demoCatalog.products.some(({ code }) => code === "PDN"));
    assert.equal((await request("/catalog/PDN", { ...product, recipe: [{ materialCode: "ADONAN", gramsPerTray: 10 }] }, "PUT")).status, 400);

    const current = async (): Promise<OperationDay> => (await request("/operation-days/current")).json();
    const day = (await current()).businessDate;
    const path = `/operation-days/${day}`;
    assert.equal((await request(`${path}/morning`, { counts: [{ productCode: "PDN", units: 0 }] })).status, 200);
    assert.equal((await request(`${path}/production-plan`, { productCode: "PDN", trays: 2 })).status, 200);
    const older = randomUUID();
    const newer = randomUUID();
    assert.equal((await request(`${path}/production-stage`, { id: older, productCode: "PDN", trays: 1, units: 2, usage: { TEPUNG: 100 } })).status, 200);
    assert.equal((await request("/catalog/PDN", { ...product, unitsPerTray: 5 }, "PUT")).status, 200);
    assert.equal((await current()).products[0].unitsPerTray, 3);
    assert.equal((await request(`${path}/production-stage`, { id: newer, productCode: "PDN", trays: 1, units: 2, usage: { TEPUNG: 200 } })).status, 200);

    const saleId = randomUUID();
    assert.equal((await request(`${path}/sales`, { id: saleId, productCode: "PDN", units: 2 })).status, 200);
    const sourcesPath = `${path}/sale-sources/PDN`;
    const sources: SaleSources = await (await request(sourcesPath)).json();
    assert.deepEqual(sources.sales[0].portions, [{ lotId: older, units: 2 }]);
    assert.equal((await request(`${sourcesPath}/${saleId}`, { portions: [{ lotId: newer, units: 3 }] }, "PUT")).status, 409);
    assert.equal((await request(`${sourcesPath}/${saleId}`, { portions: [{ lotId: newer, units: 2 }] }, "PUT")).status, 200);
    const result = (await current()).products[0];
    assert.deepEqual([result.soldUnits, result.availableUnits], [2, 2]);
    assert.equal((await request(`/closing/${day}`, {
      selections: [{ productCode: "PDN", allocation: { stored: 1, processed: 0, redirected: 0, discarded: 1 } }],
    })).status, 200);
    const report: ReportData = await (await request(`/reports/${day}`)).json();
    assert.equal(report.report?.wasteCostIdr, 500);
    assert.equal(report.report?.outcomes.stored, 1);
    assert.equal((await request(`${path}/next`, {})).status, 200);
    const next = (await current()).businessDate;
    assert.equal((await request(`/operation-days/${next}/morning`, { counts: [{ productCode: "PDN", units: 1 }] })).status, 200);
    const carried: SaleSources = await (await request(`/operation-days/${next}/sale-sources/PDN`)).json();
    assert.deepEqual(carried.lots.map(({ id, unitCostIdr, originDate }) => [id, unitCostIdr, originDate]), [[older, 500, day]]);

    assert.equal((await request("/session/logout", {})).status, 200);
    assert.equal((await request("/catalog")).status, 401);
  }),
);
