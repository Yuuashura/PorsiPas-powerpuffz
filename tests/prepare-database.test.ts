import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import type { Pool } from "pg";
import { ensureSuperadmin, saveSuperadmin } from "../server/access/superadmin";
import { connectDatabase, needsEncryption } from "../server/database";
import { prepareDatabase, prepareUntilReady } from "../server/prepare-database";
import { withBakery, withEmptyDatabase } from "./harness";

const superadmin = { email: "superadmin@example.test", password: "kata-sandi-awal" };

test("an empty database gets every table and one superadmin, and a second start creates nothing", () => withEmptyDatabase(async (pool) => {
  assert.match(await prepareDatabase(pool), /^Database kosong\. \d+ tabel PorsiPas dibuat\.$/);
  assert.match(await ensureSuperadmin(pool, {}), /Belum ada superadmin/);
  assert.match(await ensureSuperadmin(pool, superadmin), /dibuat dari \.env/);
  const saved = await pool.query("SELECT * FROM superadmins");
  assert.match(await prepareDatabase(pool), /^Database lengkap, \d+ tabel\.$/);
  assert.match(await ensureSuperadmin(pool, { ...superadmin, email: "lain@example.test" }), /sudah ada/);
  assert.deepEqual((await pool.query("SELECT * FROM superadmins")).rows, saved.rows);
}));

test("a missing table or later column is added while the stored rows stay", () => withBakery(async ({ pool }) => {
  const readRows = async () => (await pool.query("SELECT to_jsonb(r) - 'manual_forecast_units' AS saved FROM daily_product_results r ORDER BY 1")).rows;
  const before = await readRows();
  await pool.query("DROP TABLE account_activity");
  await pool.query("ALTER TABLE daily_product_results DROP COLUMN manual_forecast_units");
  assert.equal(await prepareDatabase(pool), "Database dilengkapi dengan tabel account_activity, kolom daily_product_results.manual_forecast_units.");
  assert.ok(before.length > 0);
  assert.deepEqual(await readRows(), before);
}, true));

test("a lost original column is named instead of being replaced by an empty one", () => withBakery(async ({ pool }) => {
  await pool.query("DROP TABLE account_activity");
  await pool.query("ALTER TABLE materials DROP COLUMN stock_grams");
  await assert.rejects(prepareDatabase(pool), /materials\.stock_grams hilang/);
  const { rows } = await pool.query("SELECT to_regclass('account_activity') AS name");
  assert.equal(rows[0].name, null);
}));

test("a database of another project is only used when someone asks for it", () => withEmptyDatabase(async (pool) => {
  await pool.query("CREATE TABLE catatan_lain (id integer)");
  await assert.rejects(prepareDatabase(pool), /berisi tabel lain/);
  assert.equal((await pool.query("SELECT to_regclass('bakeries') AS name")).rows[0].name, null);
  assert.match(await prepareDatabase(pool, true), /tabel PorsiPas dibuat/);
  // Only our own tables are closed to other database users.
  const { rows } = await pool.query("SELECT relname FROM pg_class WHERE relnamespace = current_schema()::regnamespace AND relkind = 'r' AND NOT relrowsecurity");
  assert.deepEqual(rows, [{ relname: "catatan_lain" }]);
}));

test("two servers that start together build the tables once", () => withEmptyDatabase(async (pool) => {
  const results = (await Promise.all([prepareDatabase(pool), prepareDatabase(pool)])).sort();
  assert.match(results[0], /^Database kosong/);
  assert.match(results[1], /^Database lengkap/);
}));

test("an invalid superadmin in .env is explained and not stored", () => withEmptyDatabase(async (pool) => {
  await prepareDatabase(pool);
  await assert.rejects(ensureSuperadmin(pool, { ...superadmin, password: "pendek" }), /SUPERADMIN_PASSWORD/);
  assert.equal((await pool.query("SELECT 1 FROM superadmins")).rowCount, 0);
  await saveSuperadmin(pool, superadmin);
}));

test("the first start takes the superadmin and the contact from .env", (context) => withEmptyDatabase(async (pool) => {
  context.mock.method(console, "log", () => {});
  await prepareUntilReady(pool, { ...superadmin, contact: { whatsapp: "0812-0000-0001" } });
  assert.deepEqual((await pool.query("SELECT email, contact_whatsapp AS whatsapp FROM superadmins, site_settings")).rows, [{ email: superadmin.email, whatsapp: "0812-0000-0001" }]);
}));

test("a wrong database password is tried once and explained", async (context) => {
  const report = context.mock.method(console, "error", () => {});
  const connect = context.mock.fn(async () => { throw Object.assign(new Error("password authentication failed"), { code: "28P01" }); });
  await prepareUntilReady({ connect } as unknown as Pool, {});
  assert.equal(connect.mock.callCount(), 1);
  assert.match(String(report.mock.calls[0].arguments[0]), /kata sandi di DATABASE_URL salah/);
});

test("a connection that the host closes while it waits does not stop the server", async (context) => {
  const report = context.mock.method(console, "error", () => {});
  const [pool, host] = [connectDatabase(), connectDatabase()];
  try {
    const { rows: [{ pid }] } = await pool.query("SELECT pg_backend_pid() AS pid");
    await host.query("SELECT pg_terminate_backend($1)", [pid]);
    for (let waited = 0; report.mock.callCount() === 0 && waited < 3000; waited += 20) await setTimeout(20);
    assert.match(String(report.mock.calls[0].arguments[0]), /PorsiPas database/);
    assert.equal((await pool.query("SELECT 1")).rowCount, 1);
  } finally {
    await Promise.all([pool.end(), host.end()]);
  }
});

test("only a Supabase address without its own choice gets encryption added", () => {
  assert.equal(needsEncryption("postgresql://a:b@aws-0-x.pooler.supabase.com:6543/postgres"), true);
  assert.equal(needsEncryption("postgresql://a:b@db.x.supabase.co/postgres?sslmode=verify-full"), false);
  assert.equal(needsEncryption("postgresql://a:b@127.0.0.1:5432/porsipas"), false);
});
