import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { Activity } from "../shared/activity";
import type { CatalogData } from "../shared/catalog";
import type { OperationDay } from "../shared/operations";
import type { Page } from "../shared/paging";
import { apiClient, expectStatus, planningBakery, signIn, signInSuperadmin, withBakery, type Api } from "./harness";

const pie = { code: "PIA", name: "Pia", kind: "Manis", variety: "", unitsPerTray: 8, openingUnits: 6, openingCostIdr: 1500, recipe: [{ materialCode: "ADONAN", gramsPerTray: 400 }] };
const bread = "UNY-CKT";
const codes = async (api: Api) => (await api.get<CatalogData>("/catalog")).products.map(({ code }) => code);
const remove = (api: Api, code: string, status: number) => expectStatus(api, `/catalog/${code}`, status, {}, "DELETE");

test("a product that was only prepared disappears with its recipe, typed history and plan", () => withBakery(async ({ api, pool }) => {
  await expectStatus(api, "/catalog", 201, pie);
  const { businessDate } = await api.get<OperationDay>("/operation-days/current");
  await pool.query("INSERT INTO sales_history_imports (bakery_id, product_code, business_date, sold_units) VALUES ($1, 'PIA', '2025-01-01', 20)", [planningBakery]);
  await pool.query("INSERT INTO production_plan (bakery_id, business_date, product_code, morning_units, planned_trays, units_per_tray) VALUES ($1, $2, 'PIA', 0, 2, 8)", [planningBakery, businessDate]);

  await remove(api, "PIA", 200);
  assert.ok(!(await codes(api)).includes("PIA"));
  assert.ok((await codes(api)).includes(bread));
  const { rows: [entry] } = await api.get<Page<Activity>>("/activity?kind=change");
  assert.equal(entry.summary, "Menghapus produk Pia");
  assert.deepEqual(entry.changes.find(({ label }) => label === "Resep per loyang"), { label: "Resep per loyang", before: "Adonan dasar 400 g", after: "dihapus" });
  await remove(api, "PIA", 404);
}, true));

test("a product with sales stays complete, also in its recipe", () => withBakery(async ({ api, pool }) => {
  const { businessDate, products } = await api.get<OperationDay>("/operation-days/current");
  await expectStatus(api, `/operation-days/${businessDate}/morning`, 200, { counts: products.map(({ code }) => ({ productCode: code, units: code === bread ? 4 : 0 })) });
  await expectStatus(api, `/operation-days/${businessDate}/sales`, 200, { id: randomUUID(), productCode: bread, units: 1 });
  const recipe = async () => (await pool.query("SELECT * FROM recipe_materials WHERE product_code = $1 ORDER BY material_code", [bread])).rows;
  const before = await recipe();
  const refused = await remove(api, bread, 409);
  assert.match((await refused.json()).message, /sudah tercatat/);
  assert.ok(before.length > 0);
  assert.deepEqual(await recipe(), before);
  assert.ok((await codes(api)).includes(bread));
}, true));

test("processed products stay once a batch uses them", () => withBakery(async ({ api, pool }) => {
  await pool.query(
    "INSERT INTO drying_batches (bakery_id, id, business_date, product_code, output_unit) SELECT bakery_id, 'uji', business_date, 'OLH-KRG', 'bungkus' FROM production_days WHERE bakery_id = $1 LIMIT 1", [planningBakery]);
  await remove(api, "OLH-KRG", 409);
  await pool.query("DELETE FROM drying_batches");
  await remove(api, "OLH-KRG", 200);
}, true));

test("removal works in the shift flow and never reaches another bakery", () => withBakery(async ({ api, base, pool }) => {
  const other = { name: "Toko Lain", email: "lain@example.test", password: "kata-sandi-lain" };
  const superadmin = await signInSuperadmin(pool, base);
  await expectStatus(superadmin, "/accounts", 201, other);
  const neighbour = await signIn(base, other);
  await expectStatus(neighbour, "/catalog", 201, { ...pie, code: "UNY-KJU", recipe: [] });
  for (const [client, status] of [[apiClient(base, ""), 401], [superadmin, 403]] as const) await remove(client, "UNY-KJU", status);

  await remove(api, "UNY-KJU", 200);
  assert.ok(!(await codes(api)).includes("UNY-KJU"));
  assert.deepEqual(await codes(neighbour), ["UNY-KJU"]);
}));
