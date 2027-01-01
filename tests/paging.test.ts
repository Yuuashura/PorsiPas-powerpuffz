import assert from "node:assert/strict";
import { test } from "node:test";
import type { BakeryAccount } from "../shared/accounts";
import type { Activity } from "../shared/activity";
import type { StockMovement } from "../shared/inventory";
import { PAGE_SIZE, parsePage, type Page } from "../shared/paging";
import type { ProcessedBatch } from "../shared/processed-stock";
import type { DryingBatch } from "../shared/shifts";
import { expectStatus, planningBakery, signInSuperadmin, withBakery, type Api } from "./harness";

const count = 2 * PAGE_SIZE + 3;

/** Reads every page and checks that no row is lost or shown twice. */
async function readAll<Row>(api: Api, path: string, idOf: (row: Row) => string) {
  const mark = path.includes("?") ? "&" : "?";
  const first = await api.get<Page<Row>>(path);
  assert.deepEqual([first.page, first.pages, first.rows.length], [1, 3, PAGE_SIZE]);
  const rows = [...first.rows];
  for (const page of [2, 3]) rows.push(...(await api.get<Page<Row>>(`${path}${mark}page=${page}`)).rows);
  assert.equal(new Set(rows.map(idOf)).size, count);
  const beyond = await api.get<Page<Row>>(`${path}${mark}page=99`);
  assert.deepEqual([beyond.page, beyond.rows.length], [3, 3]);
  for (const page of ["0", "abc", "1.5"]) await expectStatus(api, `${path}${mark}page=${page}`, 400);
  return rows;
}

test("a page number from the address is used only when it can exist", () => {
  assert.deepEqual([undefined, null, "1", "12"].map(parsePage), [1, 1, 1, 12]);
  assert.deepEqual(["", "0", "-1", "01", "1e3", "9999999", ["1"]].map(parsePage), [null, null, null, null, null, null, null]);
});

test("the account history opens page by page, newest first", () => withBakery(async ({ api, pool }) => {
  await pool.query("DELETE FROM account_activity");
  await pool.query(
    `INSERT INTO account_activity (bakery_id, kind, summary) SELECT bakery_id, 'change', 'Catatan ' || n
     FROM workspace_accounts CROSS JOIN generate_series(1, $1::int) AS n ORDER BY n`, [count]);
  const rows = await readAll<Activity>(api, "/activity?kind=change", ({ id }) => id);
  assert.deepEqual(rows.map(({ summary }) => summary), Array.from({ length: count }, (_, index) => `Catatan ${count - index}`));
  assert.deepEqual(await api.get("/activity?kind=sign-in"), { rows: [], page: 1, pages: 1 });
}));

test("material movements open page by page, newest first", () => withBakery(async ({ api, pool }) => {
  await pool.query(
    `INSERT INTO material_stock_adjustments (bakery_id, id, material_code, kind, before_grams, after_grams, note, business_date, recorded_at)
     SELECT m.bakery_id, gen_random_uuid(), m.code, 'receipt', n, n + 1, 'Nota ' || n, '2026-12-14', timestamptz '2026-12-14' + n * interval '1 minute'
     FROM materials m CROSS JOIN generate_series(1, $1::int) AS n WHERE m.code = 'ADONAN'`, [count]);
  const rows = await readAll<StockMovement>(api, "/inventory/movements", ({ id }) => id);
  assert.deepEqual([rows[0].note, rows.at(-1)?.note], [`Nota ${count}`, "Nota 1"]);
}));

const batchRows = (columns: string, values: string) => `
  WITH days AS (
    INSERT INTO production_days (bakery_id, business_date, closed_at)
    SELECT $1, date '2025-01-01' + n, now() FROM generate_series(1, $2::int) AS n ON CONFLICT DO NOTHING RETURNING business_date
  ), batches AS (
    INSERT INTO drying_batches (bakery_id, id, business_date, product_code, ${columns})
    SELECT $1, 'uji-' || business_date, business_date, 'OLH-KRG', ${values} FROM days RETURNING id
  )
  INSERT INTO drying_inputs (bakery_id, batch_id, product_code, input_units) SELECT $1, id, 'ROTI-CKT', 5 FROM batches`;

test("processed bread keeps waiting batches on the first page and can be narrowed", () => withBakery(async ({ api, pool }) => {
  await pool.query(batchRows("output_unit, output_units, output_recorded_at",
    "'bungkus', CASE WHEN business_date > '2025-01-02' THEN 3 END, CASE WHEN business_date > '2025-01-02' THEN now() END"), [planningBakery, count]);
  const rows = await readAll<ProcessedBatch>(api, "/drying", ({ id }) => id);
  assert.deepEqual([rows[0].businessDate, rows[0].outputUnits], ["2025-01-02", null]);
  assert.ok(rows.slice(1).every(({ outputUnits }) => outputUnits === 3));
  const { id } = rows[30];
  assert.deepEqual((await api.get<Page<ProcessedBatch>>(`/drying?batch=${id}`)).rows, [rows[30]]);
  assert.deepEqual((await api.get<Page<ProcessedBatch>>(`/drying?date=${rows[30].businessDate}`)).rows, [rows[30]]);
  for (const query of ["date=besok", "batch=a&batch=b"]) await expectStatus(api, `/drying?${query}`, 400);
}, true));

test("dried bread of a shift bakery opens page by page", () => withBakery(async ({ api, pool }) => {
  await pool.query(batchRows("output_pieces, confirmed_at", "6, now()"), ["dapur-roti", count]);
  const rows = await readAll<DryingBatch>(api, "/drying", ({ id }) => id);
  assert.equal(rows.at(-1)?.businessDate, "2025-01-02");
}));

test("superadmin pages through the accounts and finds one by name, email or username", () => withBakery(async ({ base, pool }) => {
  const superadmin = await signInSuperadmin(pool, base);
  await pool.query(
    `WITH shops AS (
       INSERT INTO bakeries (id, name, operation_mode) SELECT 'uji-' || n, 'Toko ' || lpad(n::text, 2, '0'), 'planning'
       FROM generate_series(1, $1::int - 1) AS n RETURNING id, name
     )
     INSERT INTO workspace_accounts (email, username, bakery_id, password_hash)
     SELECT id || '@toko.test', CASE WHEN id = 'uji-7' THEN 'roti_tujuh' END, id, 'x' FROM shops`, [count]);
  await readAll<BakeryAccount>(superadmin, "/accounts", ({ bakeryId }) => bakeryId);
  const find = async (search: string) => (await superadmin.get<Page<BakeryAccount>>(`/accounts?search=${encodeURIComponent(search)}`)).rows.map(({ bakeryId }) => bakeryId);
  for (const search of ["TOKO 07", " uji-7@toko ", "roti_tujuh"]) assert.deepEqual(await find(search), ["uji-7"]);
  assert.deepEqual(await find("%"), []);
  assert.deepEqual(await find("_"), ["uji-7"]);
  await expectStatus(superadmin, "/accounts?search=a&search=b", 400);
}));
