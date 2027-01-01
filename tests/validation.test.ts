import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { PlanningCatalogData } from "../shared/catalog";
import type { MaterialStock } from "../shared/inventory";
import type { OperationDay } from "../shared/operations";
import type { ProductionDay } from "../shared/production";
import type { ReportData } from "../shared/reports";
import type { BakeryProfile } from "../shared/workspace";
import { apiClient, bread, expectStatus, signInSuperadmin, withBakery, type Api } from "./harness";

async function expectReason(api: Api, path: string, status: number, reason: RegExp, body: object, method?: string) {
  const response = await expectStatus(api, path, status, body, method);
  const { message } = await response.json();
  assert.match(message, reason, `${path} ${JSON.stringify(body)}`);
}

test("the API names the refused account field and saves nothing", () => withBakery(async ({ base, pool }) => {
  const superadmin = await signInSuperadmin(pool, base);
  const account = { name: "Roti Melati", email: "melati@example.test", password: "kata-sandi-awal" };
  const refusals: [Partial<Record<keyof typeof account, unknown>>, RegExp][] = [
    [{ name: "  " }, /Nama bakery wajib diisi/],
    [{ name: "Roti\u0000Melati" }, /Nama bakery .*tidak terlihat/],
    [{ email: "melati@toko" }, /email lengkap/],
    [{ email: "melati\u0000@example.test" }, /email lengkap/],
    [{ password: "pendek" }, /Kata sandi minimal 8/],
    [{ password: "kata-sandi-awal " }, /spasi/],
  ];
  for (const [change, reason] of refusals) await expectReason(superadmin, "/accounts", 400, reason, { ...account, ...change });
  assert.equal((await pool.query("SELECT 1 FROM bakeries WHERE name LIKE 'Roti%'")).rowCount, 0);
  await expectReason(apiClient(base, ""), "/session/login", 400, /email/, { identifier: "melati\u0000@example.test", password: "x" });
}));

test("the API names the refused profile field and keeps the saved profile", () => withBakery(async ({ api }) => {
  const profile = await api.get<BakeryProfile>("/profile");
  const refusals: [Partial<Record<keyof BakeryProfile, unknown>>, RegExp][] = [
    [{ name: "" }, /Nama bakery wajib diisi/],
    [{ timezone: "Asia/Tokyo" }, /zona waktu/i],
    [{ openingTime: "18:00", closingTime: "08:00" }, /setelah jam buka/],
    [{ openingTime: "8" }, /jam buka dan jam tutup/],
    [{ trayCapacity: 10_001 }, /[Kk]apasitas oven/],
    [{ trayCapacity: 2.5 }, /[Kk]apasitas oven/],
    [{ trayCapacity: null }, /[Kk]apasitas oven/],
  ];
  for (const [change, reason] of refusals) await expectReason(api, "/profile", 400, reason, { ...profile, ...change }, "PUT");
  assert.deepEqual(await api.get("/profile"), profile);
}, true));

test("catalog and inventory name the refused field before anything is written", () => withBakery(async ({ api }) => {
  const material = { code: "GULA", name: "Gula", stockGrams: 100, costPerKgIdr: 15_000 };
  const materialRefusals: [Partial<Record<keyof typeof material, unknown>>, RegExp][] = [
    [{ name: " " }, /Nama bahan wajib diisi/],
    [{ name: "Gula\u0000" }, /tidak terlihat/],
    [{ code: "GULA PASIR" }, /tanpa spasi/],
    [{ stockGrams: -1 }, /[Ss]tok awal/],
    [{ stockGrams: 1.5 }, /[Ss]tok awal/],
    [{ costPerKgIdr: 100_000_001 }, /[Hh]arga per kg/],
    [{ costPerKgIdr: "15000" }, /[Hh]arga per kg/],
  ];
  for (const [change, reason] of materialRefusals) await expectReason(api, "/inventory/materials", 400, reason, { ...material, ...change });
  await expectReason(api, "/inventory/materials/ADONAN/price", 400, /[Hh]arga per kg/, { costPerKgIdr: 100_000_001 }, "PUT");
  await expectReason(api, "/inventory/adjustments", 400, /[Aa]lasan/, {
    id: randomUUID(), materialCode: "ADONAN", kind: "correction", grams: 1, expectedGrams: 600, note: " ",
  });
  assert.equal((await api.get<MaterialStock[]>("/inventory/materials")).some(({ code }) => code === "GULA"), false);

  const product = { code: "PIA", name: "Pia", kind: "Manis", variety: "", unitsPerTray: 8, openingUnits: 0, openingCostIdr: null, recipe: [] };
  const productRefusals: [Partial<Record<keyof typeof product | "photoData", unknown>>, RegExp][] = [
    [{ name: "" }, /Nama produk wajib diisi/],
    [{ variety: "a".repeat(101) }, /Varian maksimal 100/],
    [{ code: "PIA KACANG" }, /tanpa spasi/],
    [{ code: "tambah" }, /sudah dipakai menu/],
    [{ kind: "Pedas" }, /[Jj]enis/],
    [{ unitsPerTray: 0 }, /per loyang/],
    [{ openingUnits: -2 }, /[Ss]tok awal/],
    [{ openingUnits: 1, openingCostIdr: 100_000_001 }, /[Bb]iaya/],
    [{ photoData: "data:image/png;base64,AAAA" }, /foto JPG atau PNG/],
    [{ recipe: [{ materialCode: "ADONAN", gramsPerTray: 0 }] }, /[Rr]esep/],
  ];
  for (const [change, reason] of productRefusals) await expectReason(api, "/catalog", 400, reason, { ...product, ...change });
  await expectReason(api, "/catalog/PIA%20KACANG", 400, /tanpa spasi/, product, "PUT");
}, true));

test("a shift bakery cannot store values that only planning uses", () => withBakery(async ({ api }) => {
  await expectReason(api, "/catalog", 400, /Manis atau Gurih/, { code: "KERING", name: "Roti kering", kind: "Olahan", variety: "" });
  const profile = await api.get<BakeryProfile>("/profile");
  await expectStatus(api, "/profile", 200, { ...profile, trayCapacity: 9 }, "PUT");
  assert.deepEqual(await api.get("/profile"), profile);
}));

test("input that no longer matches the saved rows asks for a reload", () => withBakery(async ({ api, pool }) => {
  const { businessDate, products } = await api.get<OperationDay>("/operation-days/current");
  await expectReason(api, `/operation-days/${businessDate}/morning`, 409, /Muat ulang/, {
    counts: products.slice(1).map(({ code, openingUnits }) => ({ productCode: code, units: openingUnits })),
  });
  await pool.query("ALTER TABLE products ADD CHECK (name <> 'Bentrok')");
  await expectReason(api, "/catalog", 409, /Muat ulang/, {
    code: "PIA", name: "Bentrok", kind: "Manis", variety: "", unitsPerTray: 8, openingUnits: 0, openingCostIdr: null, recipe: [],
  });
}, true));

test("a form that was opened before another change does not undo that change", () => withBakery(async ({ api }) => {
  const profile = await api.get<BakeryProfile>("/profile");
  await expectStatus(api, "/profile", 200, { ...profile, trayCapacity: 40 }, "PUT");
  await expectReason(api, "/profile", 409, /berubah sejak formulir dibuka/, { ...profile, closingTime: "21:00" }, "PUT");
  assert.equal((await api.get<BakeryProfile>("/profile")).trayCapacity, 40);

  const read = async () => (await api.get<PlanningCatalogData>("/catalog")).products.find(({ code }) => code === bread);
  const opened = { ...await read(), openingUnits: 0, openingCostIdr: null };
  await expectStatus(api, `/catalog/${bread}`, 200, { ...opened, recipe: [{ materialCode: "ADONAN", gramsPerTray: 700 }] }, "PUT");
  await expectReason(api, `/catalog/${bread}`, 409, /berubah sejak formulir dibuka/, { ...opened, variety: "Isi lumer" }, "PUT");
  assert.deepEqual((await read())?.recipe, [{ materialCode: "ADONAN", gramsPerTray: 700 }]);
}, true));

test("text that PostgreSQL cannot store is a refused input, not a database outage", () => withBakery(async ({ api }) => {
  const { businessDate } = await api.get<OperationDay>("/operation-days/current");
  const path = `/operation-days/${businessDate}`;
  const hidden = "ROTI\u0000CKT";
  for (const [route, body] of [
    [`${path}/forecast`, { productCode: hidden, units: 1 }],
    [`${path}/production-close`, { productCode: hidden }],
    ["/drying/exits", { id: randomUUID(), productCode: hidden, units: 1, kind: "sale" }],
    [`/drying/${encodeURIComponent(hidden)}/confirm`, { outputUnits: 1 }],
  ] as const) await expectStatus(api, route, 400, body);
  await expectStatus(api, `${path}/sale-sources/${encodeURIComponent(hidden)}`, 400);
}, true));

test("a body in an unsupported encoding is refused, not reported as a database outage", () => withBakery(async ({ base }) => {
  const headers = { "Content-Type": "application/json; charset=latin1" };
  const response = await fetch(`${base}/session/login`, { method: "POST", headers, body: "{}" });
  assert.equal(response.status, 415);
}));

test("a stage whose cost per bread cannot be stored explains the problem and keeps stock unchanged", () => withBakery(async ({ api, pool }) => {
  const { businessDate, products } = await api.get<OperationDay>("/operation-days/current");
  const path = `/operation-days/${businessDate}`;
  await expectStatus(api, `${path}/morning`, 200, {
    counts: products.map(({ code, openingUnits }) => ({ productCode: code, units: openingUnits })),
  });
  await pool.query("UPDATE materials SET cost_per_kg_idr = 2147483647, stock_grams = 1000000 WHERE code = 'ADONAN'");
  await expectStatus(api, `${path}/production-draft`, 200, {
    selections: [{ productCode: bread, trays: 1, previousTrays: null, usedTrays: 0 }], acknowledgeShortage: false,
  });
  const before = await api.get<ProductionDay>("/production");
  await expectReason(api, `${path}/production-stage`, 400, /[Bb]iaya bahan per roti/, {
    id: randomUUID(), productCode: bread, trays: 1, units: 1, usage: { ADONAN: 1_000_000, COKELAT: 0 },
  });
  assert.deepEqual(await api.get("/production"), before);
}, true));

test("a day with an extreme waste cost can still be closed and reported", () => withBakery(async ({ api, pool }) => {
  const { businessDate, products } = await api.get<OperationDay>("/operation-days/current");
  await pool.query("UPDATE daily_product_results SET unit_cost_idr = 2000000000 WHERE product_code = $1", [bread]);
  await expectStatus(api, `/operation-days/${businessDate}/morning`, 200, {
    counts: products.map(({ code, openingUnits }) => ({ productCode: code, units: openingUnits })),
  });
  const nothing = { stored: 0, processed: 0, redirected: 0, discarded: 0 };
  await expectStatus(api, `/closing/${businessDate}`, 200, {
    selections: products.map(({ code, openingUnits }) => ({
      productCode: code, targetCode: null,
      allocation: code === bread ? { ...nothing, discarded: openingUnits } : { ...nothing, stored: openingUnits },
    })),
  });
  const { report } = await api.get<ReportData>(`/reports/${businessDate}`);
  assert.equal(report?.day.wasteCostIdr, 8_000_000_000);
}, true));

test("history refuses future, repeated, implausible and already used dates with the reason", () => withBakery(async ({ api, pool }) => {
  const { businessDate } = await api.get<OperationDay>("/operation-days/current");
  const row = { businessDate: "2024-11-05", soldUnits: 11, stockout: false, unmetUnits: null };
  const path = `/operation-days/${businessDate}/history`;
  await expectReason(api, path, 400, /sebelum hari operasional/, { productCode: bread, history: [{ ...row, businessDate }] });
  await expectReason(api, path, 400, /[Tt]anggal .*lebih dari sekali/, { productCode: bread, history: [row, row] });
  await expectReason(api, path, 400, /tahun 2000/, { productCode: bread, history: [{ ...row, businessDate: "1024-11-05" }] });
  await pool.query("INSERT INTO production_days (bakery_id, business_date) SELECT id, '2024-11-05' FROM bakeries WHERE operation_mode = 'planning'");
  await pool.query(`INSERT INTO daily_product_results (bakery_id, business_date, product_code, morning_units, produced_units, sold_units)
    SELECT id, '2024-11-05', $1, 0, 0, 0 FROM bakeries WHERE operation_mode = 'planning'`, [bread]);
  await expectReason(api, path, 409, /5 November 2024/, { productCode: bread, history: [row] });
}, true));
