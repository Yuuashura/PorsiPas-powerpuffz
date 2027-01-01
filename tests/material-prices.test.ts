import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { Activity } from "../shared/activity";
import { purchaseCostIdr, type MaterialStock, type StockMovement } from "../shared/inventory";
import type { OperationDay } from "../shared/operations";
import type { Page } from "../shared/paging";
import { expectStatus, planningBakery, signIn, signInSuperadmin, withBakery, type Api } from "./harness";

const flour = { code: "TERIGU", name: "Tepung terigu", stockGrams: 1000, costPerKgIdr: 16_000 };
const stockOf = async (api: Api, code: string) => (await api.get<MaterialStock[]>("/inventory/materials")).find((material) => material.code === code);
const movementsOf = async (api: Api, kind = "") => (await api.get<Page<StockMovement>>(`/inventory/movements${kind && `?kind=${kind}`}`)).rows;
const receipt = (grams: number, costPerKgIdr: number | undefined, note = "") => ({ id: randomUUID(), materialCode: flour.code, kind: "receipt", grams, costPerKgIdr, note });
const remove = (api: Api, code: string, status: number) => expectStatus(api, `/inventory/materials/${code}`, status, {}, "DELETE");

test("every purchase keeps its own price and the latest one becomes the price of the material", () => withBakery(async ({ api }) => {
  await expectStatus(api, "/inventory/materials", 201, flour);
  const first = receipt(10_000, 15_000, "Toko Makmur");
  await expectStatus(api, "/inventory/adjustments", 200, first);
  await expectStatus(api, "/inventory/adjustments", 200, first);
  await expectStatus(api, "/inventory/adjustments", 409, { ...first, costPerKgIdr: 14_000 });
  await expectStatus(api, "/inventory/adjustments", 200, receipt(50_000, 14_000, "Toko Sumber"));
  for (const price of [-1, 1.5, "14000", 100_000_001]) await expectStatus(api, "/inventory/adjustments", 400, receipt(1, price as number));

  assert.deepEqual(await stockOf(api, flour.code), { ...flour, stockGrams: 61_000, costPerKgIdr: 14_000 });
  const movements = await movementsOf(api);
  assert.deepEqual(movements.map(({ note, afterGrams, beforeGrams, costPerKgIdr }) => [note, afterGrams - beforeGrams, costPerKgIdr]),
    [["Toko Sumber", 50_000, 14_000], ["Toko Makmur", 10_000, 15_000]]);
  assert.equal(purchaseCostIdr(10_000, 15_000), 150_000);
  const { rows: [entry] } = await api.get<Page<Activity>>("/activity?kind=change");
  assert.ok(entry.changes.some(({ label, after }) => label === "Harga per kg" && after === "Rp14.000"));

  await expectStatus(api, "/inventory/adjustments", 200, receipt(1000, undefined));
  assert.equal((await stockOf(api, flour.code))?.costPerKgIdr, 14_000);
}, true));

test("movements can be narrowed to purchases, corrections or production, which names the bread", () => withBakery(async ({ api }) => {
  const { businessDate, products } = await api.get<OperationDay>("/operation-days/current");
  const day = `/operation-days/${businessDate}`;
  await expectStatus(api, "/inventory/adjustments", 200, { ...receipt(500, 30_000), materialCode: "ADONAN" });
  await expectStatus(api, "/inventory/adjustments", 200, { id: randomUUID(), materialCode: "KEJU", kind: "correction", grams: 1, expectedGrams: (await stockOf(api, "KEJU"))?.stockGrams, note: "Hitung fisik" });
  await expectStatus(api, `${day}/morning`, 200, { counts: products.map(({ code }) => ({ productCode: code, units: 0 })) });
  await expectStatus(api, `${day}/production-draft`, 200, { selections: [{ productCode: "ROTI-CKT", trays: 1, previousTrays: null, usedTrays: 0 }], acknowledgeShortage: true });
  await expectStatus(api, `${day}/production-stage`, 200, { id: randomUUID(), productCode: "ROTI-CKT", trays: 1, units: 12, usage: { ADONAN: 100, COKELAT: 20 } });

  assert.deepEqual((await movementsOf(api, "receipt")).map(({ materialCode, costPerKgIdr }) => [materialCode, costPerKgIdr]), [["ADONAN", 30_000]]);
  assert.deepEqual((await movementsOf(api, "correction")).map(({ materialCode, note }) => [materialCode, note]), [["KEJU", "Hitung fisik"]]);
  const used = await movementsOf(api, "usage");
  assert.deepEqual(used.map(({ materialCode }) => materialCode).sort(), ["ADONAN", "COKELAT"]);
  assert.ok(used.every(({ note, costPerKgIdr }) => note === "Untuk Roti Cokelat" && costPerKgIdr === null));
  assert.equal((await movementsOf(api)).length, 4);
  await expectStatus(api, "/inventory/movements?kind=lain", 400);
}, true));

test("only a material without recipe or production can be removed", () => withBakery(async ({ api, base, pool }) => {
  await expectStatus(api, "/inventory/materials", 201, flour);
  await expectStatus(api, "/inventory/adjustments", 200, receipt(500, 15_000));
  const other = { name: "Toko Lain", email: "lain@example.test", password: "kata-sandi-lain" };
  await expectStatus(await signInSuperadmin(pool, base), "/accounts", 201, other);
  const neighbour = await signIn(base, other);
  await expectStatus(neighbour, "/inventory/materials", 201, flour);

  const refused = await (await remove(api, "ADONAN", 409)).json();
  assert.match(refused.message, /masih dipakai di resep .*Roti Cokelat/);
  await pool.query("DELETE FROM recipe_materials WHERE material_code = 'KEJU'");
  await pool.query(
    `INSERT INTO daily_product_results (bakery_id, business_date, product_code, morning_units, produced_units, sold_units)
     SELECT bakery_id, max(business_date), 'ROTI-KJU', 0, 0, 0 FROM production_days WHERE bakery_id = $1 GROUP BY 1 ON CONFLICT DO NOTHING`, [planningBakery]);
  await pool.query(
    `INSERT INTO daily_material_usage (bakery_id, business_date, material_code, before_grams, used_grams)
     SELECT bakery_id, max(business_date), 'KEJU', 100, 5 FROM production_days WHERE bakery_id = $1 GROUP BY 1`, [planningBakery]);
  assert.match((await (await remove(api, "KEJU", 409)).json()).message, /pernah dipakai untuk produksi/);

  await remove(api, flour.code, 200);
  await remove(api, flour.code, 404);
  assert.equal(await stockOf(api, flour.code), undefined);
  assert.equal((await movementsOf(api)).filter(({ materialCode }) => materialCode === flour.code).length, 0);
  assert.equal((await api.get<Page<Activity>>("/activity?kind=change")).rows[0].summary, "Menghapus bahan Tepung terigu");
  assert.ok(await stockOf(neighbour, flour.code));
}, true));

test("the shift flow records purchases without a price", () => withBakery(async ({ api }) => {
  await expectStatus(api, "/inventory/adjustments", 200, { ...receipt(500, 15_000), materialCode: "ADONAN" });
  assert.equal((await movementsOf(api))[0].costPerKgIdr, null);
}));
