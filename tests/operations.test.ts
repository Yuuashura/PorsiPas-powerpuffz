import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import express from "express";
import { Pool } from "pg";
import type { ClosingData, ClosingSelection } from "../shared/closing";
import type { DryingData } from "../shared/contracts";
import { createApi } from "../server/api";
import { readClosing, saveClosing } from "../server/closing";
import { connectDatabase } from "../server/database";

test("closing a day prepares only the chosen bread and confirming twice keeps one stock entry", async () => {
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
    const planResponse = await fetch(`${base}/dashboard`);
    assert.equal(planResponse.status, 200);
    const plan = await planResponse.json();
    assert.deepEqual(plan.products.map((p: { name: string; plannedUnits: number }) => [p.name, p.plannedUnits]), [
      ["Unyil Cokelat", 72], ["Unyil Keju", 60], ["Unyil Sosis", 48], ["Unyil Abon", 24],
    ]);

    const post = (path: string, body: object) =>
      fetch(`${base}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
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
    assert.deepEqual(await (await fetch(`${base}/drying`)).json(), { batch: null, dryStockPieces: 0 });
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
      INSERT INTO daily_product_results (bakery_id, business_date, product_code, morning_units, produced_units, sold_units)
      SELECT 'bakery-lain', business_date, product_code, morning_units, produced_units, sold_units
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
      INSERT INTO daily_product_results (bakery_id, business_date, product_code, morning_units, produced_units, sold_units)
      VALUES ('dapur-unyil', '2026-12-13', 'UNY-CKT', 0, 2, 0),
             ('dapur-unyil', '2026-12-14', 'UNY-CKT', 0, 2, 0);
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
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await pool.end();
    await admin.query(`DROP SCHEMA ${schemaName} CASCADE`);
    await admin.end();
  }
});
