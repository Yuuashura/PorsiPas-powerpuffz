import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { test } from "node:test";
import type { Activity } from "../shared/activity";
import type { Page } from "../shared/paging";
import { findDescription } from "../server/activity/change-log";
import { describeDevice } from "../server/activity/device";
import { dayAfter, type OperationDay } from "../shared/operations";
import {
  bread, cheese, confirmMorning, expectStatus, planningBakery, signIn, signInSuperadmin, withBakery, type Api,
} from "./harness";

const activityOf = async (api: Api, query = "") => (await api.get<Page<Activity>>(`/activity${query}`)).rows;
const changesOf = (api: Api) => activityOf(api, "?kind=change");

test("activity dates include the whole local day and only the selected shop and kind", () => withBakery(async ({ api, pool }) => {
  await pool.query(
    `INSERT INTO account_activity (bakery_id, kind, summary, occurred_at) VALUES
       ($1, 'change', 'Before', '2026-12-29 16:59:59.999999+00'),
       ($1, 'change', 'Start',  '2026-12-29 17:00:00+00'),
       ($1, 'account', 'Email', '2026-12-30 02:00:00+00'),
       ($1, 'change', 'End',    '2026-12-30 16:59:59.999999+00'),
       ($1, 'change', 'After',  '2026-12-30 17:00:00+00')`, [planningBakery],
  );
  await pool.query(
    `INSERT INTO account_activity (bakery_id, kind, summary, occurred_at)
     SELECT id, 'change', 'Other shop', '2026-12-30 02:00:00+00' FROM bakeries WHERE id <> $1`, [planningBakery],
  );
  const changes = async (range: string) => (await activityOf(api, `?kind=change&${range}`)).map(({ summary }) => summary);
  assert.deepEqual(await changes("from=2026-12-30&to=2026-12-30"), ["End", "Start"]);
  assert.deepEqual(await changes("from=2026-12-30"), ["After", "End", "Start"]);
  assert.deepEqual(await changes("to=2026-12-30"), ["End", "Start", "Before"]);
  assert.deepEqual(await changes("from=2026-12-29&to=2026-12-31"), ["After", "End", "Start", "Before"]);
}, true));

test("the same events follow the shop timezone when the owner changes it", () => withBakery(async ({ api, pool }) => {
  await pool.query(
    `INSERT INTO account_activity (bakery_id, kind, summary, occurred_at) VALUES
       ($1, 'change', 'Midnight in Jayapura', '2026-12-29 15:00:00+00'),
       ($1, 'change', 'Midnight in Makassar', '2026-12-29 16:00:00+00'),
       ($1, 'change', 'Midnight in Jakarta',  '2026-12-29 17:00:00+00')`, [planningBakery],
  );
  for (const [timezone, expected] of [["Asia/Jakarta", 1], ["Asia/Makassar", 2], ["Asia/Jayapura", 3]] as const) {
    await pool.query("UPDATE bakeries SET timezone = $1 WHERE id = $2", [timezone, planningBakery]);
    const rows = await activityOf(api, "?kind=change&from=2026-12-30&to=2026-12-30");
    assert.equal(rows.length, expected, timezone);
  }
}, true));

test("activity history rejects invalid, repeated and reversed dates", () => withBakery(async ({ api }) => {
  for (const query of [
    "from=2026-02-29", "to=2026-04-31", "from=2026-12-31&to=2026-12-30",
    "from=2026-12-29&from=2026-12-30", "to=2026-12-29&to=2026-12-30",
  ]) {
    await expectStatus(api, `/activity?${query}`, 400);
  }
  await expectStatus(api, "/activity?from=2024-02-29&to=2024-02-29", 200);
}));

test("every route that changes shop data has a description", async () => {
  const folders = ["server/planning-flow", "server/shift-flow"];
  const files = ["server/bakery-profile.ts", "server/inventory-routes.ts", "server/product-removal.ts"];
  for (const folder of folders) files.push(...(await readdir(folder)).map((file) => `${folder}/${file}`));
  const routes = (await Promise.all(files.map((file) => readFile(file, "utf8"))))
    .flatMap((source) => [...source.matchAll(/api\.(post|put|delete)\("([^"]+)"/g)].map(([, method, path]) => [method.toUpperCase(), path]));
  assert.ok(routes.length > 20, String(routes.length));
  for (const [method, path] of routes) assert.ok(findDescription(method, path.replaceAll(/:\w+/g, "x")), `${method} ${path}`);
});

test("editing a product notes what it was and what it became", () => withBakery(async ({ api }) => {
  const edit = { name: "Unyil Cokelat Lumer", kind: "Manis", variety: "Isi cokelat", unitsPerTray: 10, openingUnits: 0, recipe: [{ materialCode: "ADONAN", gramsPerTray: 650 }] };
  await expectStatus(api, `/catalog/${bread}`, 400, { ...edit, name: " " }, "PUT");
  await expectStatus(api, `/catalog/${bread}`, 200, edit, "PUT");
  await expectStatus(api, `/catalog/${bread}`, 200, edit, "PUT");
  await expectStatus(api, `/inventory/materials/KEJU/price`, 200, { costPerKgIdr: 120_000 }, "PUT");
  const [price, product, ...rest] = await changesOf(api);
  assert.deepEqual(rest, []);
  assert.equal(product.summary, "Mengubah produk Unyil Cokelat");
  assert.deepEqual(product.changes, [
    { label: "Nama", before: "Unyil Cokelat", after: "Unyil Cokelat Lumer" },
    { label: "Roti per loyang", before: "12", after: "10" },
    { label: "Resep per loyang", before: "Adonan dasar 600 g, Isian cokelat 120 g", after: "Adonan dasar 650 g" },
  ]);
  assert.deepEqual([price.summary, price.changes], ["Mengubah harga Keju parut", [{ label: "Harga per kg", before: "Rp115.000", after: "Rp120.000" }]]);
}, true));

test("a working day leaves a readable trail and a repeated request leaves one entry", () => withBakery(async ({ api, base, pool }) => {
  const { businessDate } = await api.get<OperationDay>("/operation-days/current");
  const day = `/operation-days/${businessDate}`;
  await expectStatus(api, `${day}/morning`, 200, { counts: [{ productCode: bread, units: 4 }, { productCode: "UNY-KJU", units: 8 }] });
  const sale = { id: randomUUID(), productCode: bread, units: 3 };
  await expectStatus(api, `${day}/sales`, 200, sale);
  await expectStatus(api, `${day}/sales`, 200, sale);
  await Promise.all([1, 2].map(() => expectStatus(api, `${day}/sales/${sale.id}`, 200, {}, "DELETE")));
  const entries = await changesOf(api);
  assert.deepEqual(entries.map(({ summary }) => summary).sort(), ["Memeriksa stok pagi", "Mencatat penjualan Unyil Cokelat", "Menghapus penjualan Unyil Cokelat"]);
  assert.deepEqual(entries.find(({ summary }) => summary.startsWith("Menghapus"))?.changes[0], { label: "Terjual", before: "3 roti", after: "Dihapus" });

  const other = { name: "Toko Lain", email: "lain@example.test", password: "kata-sandi-lain" };
  await expectStatus(await signInSuperadmin(pool, base), "/accounts", 201, other);
  assert.deepEqual((await activityOf(await signIn(base, other))).map(({ summary }) => summary), ["Masuk"]);
}, true));

test("a corrected morning count notes both numbers, and a repeated one notes nothing", () => withBakery(async ({ api }) => {
  const { dayPath } = await confirmMorning(api);
  const correct = (units: number, status = 200) => expectStatus(api, `${dayPath}/morning/${bread}`, status, { expectedUnits: 4, units }, "PUT");
  await correct(5, 400);
  await correct(3);
  await correct(3);
  const [entry, morning, ...rest] = await changesOf(api);
  assert.deepEqual([entry.summary, entry.changes[0]], ["Mengubah hitungan stok pagi Unyil Cokelat", { label: "Layak jual", before: "4 roti", after: "3 roti" }]);
  assert.deepEqual([morning.summary, rest], ["Memeriksa stok pagi", []]);
}, true));

test("closing a plan is noted once, and again for a new plan of the same day", () => withBakery(async ({ api, pool }) => {
  const { dayPath } = await confirmMorning(api);
  const plan = (codes: string[]) => expectStatus(api, `${dayPath}/production-draft`, 200, {
    selections: codes.map((productCode) => ({ productCode, trays: 0, previousTrays: null, usedTrays: 0 })), acknowledgeShortage: false,
  });
  const close = (productCode: string) => expectStatus(api, `${dayPath}/production-close`, 200, { productCode });
  await plan([bread, cheese]);
  for (const code of [bread, bread, cheese]) await close(code);
  // A product that is deleted and added again starts without a plan.
  await pool.query("DELETE FROM production_plan WHERE product_code = $1", [bread]);
  await plan([bread]);
  await close(bread);
  const closed = (await changesOf(api)).map(({ summary }) => summary).filter((summary) => summary.startsWith("Menutup rencana"));
  assert.deepEqual(closed, ["Menutup rencana Unyil Cokelat", "Menutup rencana Unyil Keju", "Menutup rencana Unyil Cokelat"]);
}, true));

test("no other spelling of an address changes stock behind the back of the history", () => withBakery(async ({ api }) => {
  await expectStatus(api, "/inventory/materials", 201, { code: "GULA", name: "Gula", stockGrams: 50, costPerKgIdr: 15_000 });
  await expectStatus(api, "/inventory/materials/%47ULA", 200, {}, "DELETE");
  assert.deepEqual((await changesOf(api)).map(({ summary }) => summary), ["Menghapus bahan Gula", "Menambah bahan Gula"]);
  const receipt = { id: randomUUID(), materialCode: "ADONAN", kind: "receipt", grams: 100, note: "" };
  for (const path of ["/inventory/adjustments/", "/Inventory/Adjustments"]) await expectStatus(api, path, 404, receipt);
  assert.equal((await changesOf(api)).length, 2);
}, true));

test("every write has its own entry, and a day is closed and followed once", () => withBakery(async ({ api }) => {
  const { businessDate, dayPath } = await confirmMorning(api);
  const id = randomUUID();
  await expectStatus(api, `${dayPath}/sales`, 200, { id, productCode: bread, units: 1 });
  await expectStatus(api, "/inventory/adjustments", 200, { id, materialCode: "ADONAN", kind: "receipt", grams: 100, note: "" });
  const selections = [[bread, 3], [cheese, 8]].map(([productCode, stored]) =>
    ({ productCode, targetCode: null, allocation: { stored, processed: 0, redirected: 0, discarded: 0 } }));
  const nextDate = dayAfter(businessDate);
  for (const [path, body] of [[`/closing/${businessDate}`, { selections }], [`${dayPath}/next`, { nextDate }]] as const) {
    await Promise.all([expectStatus(api, path, 200, body), expectStatus(api, path, 200, body)]);
  }
  assert.deepEqual((await changesOf(api)).map(({ summary }) => summary).sort(), [
    "Memeriksa stok pagi", "Memulai hari berikutnya", "Mencatat bahan masuk Adonan dasar", "Mencatat penjualan Unyil Cokelat", "Menutup hari",
  ]);
}, true));

test("sign-ins, failed attempts and admin changes appear with their device", () => withBakery(async ({ api, base, pool }) => {
  const superadmin = await signInSuperadmin(pool, base);
  const { rows: [{ id }] } = await pool.query("SELECT bakery_id AS id FROM workspace_accounts");
  await expectStatus(api, "/session/login", 401, { identifier: "bakery@example.test", password: "salah" });
  await expectStatus(superadmin, `/accounts/${id}/password`, 200, { password: "kata-sandi-admin" }, "PUT");
  const again = await signIn(base, { email: "bakery@example.test", password: "kata-sandi-admin" });
  const entries = await activityOf(again);
  assert.deepEqual(entries.map(({ kind, summary }) => [kind, summary]), [
    ["sign-in", "Masuk"], ["account", "Admin mengganti kata sandi"], ["sign-in", "Percobaan masuk gagal, kata sandi salah"], ["sign-in", "Masuk"],
  ]);
  assert.deepEqual([entries[0].visitor, entries[1].visitor, entries[1].device], ["127.0.0.1", null, "Admin PorsiPas"]);
  assert.equal((await activityOf(again, "?kind=sign-in")).length, 3);
  for (const query of ["kind=lain", "page=0", "page=-1", "page=abc", "page=1&page=2"]) await expectStatus(again, `/activity?${query}`, 400);
}));

test("devices are named the way owners know them", () => {
  const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
  assert.equal(describeDevice(chrome), "Chrome di Windows");
  assert.equal(describeDevice(`${chrome} Edg/140.0`), "Edge di Windows");
  assert.equal(describeDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1"), "Safari di iPhone");
  assert.equal(describeDevice("Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140.0 Mobile Safari/537.36"), "Chrome di Android");
  assert.equal(describeDevice("curl/8"), "Perangkat tidak dikenal");
});
