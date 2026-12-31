import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { SaleSources } from "../shared/bread-stock";
import { emptyAllocation, type Allocation } from "../shared/closing";
import type { ForecastDay } from "../shared/forecast";
import { dayAfter, type OperationDay } from "../shared/operations";
import type { BakeryProfile } from "../shared/workspace";
import { apiClient, bread, cheese, confirmMorning, expectStatus, planningBakery, signInSuperadmin, withBakery, type Api } from "./harness";

/** The database refuses some of these as well, with the same status but another reason. So the reason counts. */
async function refused(api: Api, path: string, reason: RegExp, body: object, method?: string) {
  const response = await expectStatus(api, path, 409, body, method);
  assert.match((await response.json()).message, reason, path);
}

const usage = { ADONAN: 600, COKELAT: 120 };
const stage = () => ({ id: randomUUID(), productCode: bread, trays: 1, units: 12, usage });
const sale = (units: number) => ({ id: randomUUID(), productCode: bread, units });
const draft = (trays: number, previousTrays: number | null = null) =>
  ({ acknowledgeShortage: false, selections: [{ productCode: bread, trays, previousTrays, usedTrays: 0 }] });

const closing = (choices: Record<string, Partial<Allocation>>) => ({
  selections: Object.entries(choices).map(([productCode, allocation]) =>
    ({ productCode, targetCode: allocation.processed ? "OLH-KRG" : null, allocation: { ...emptyAllocation(), ...allocation } })),
});

test("a closed day refuses every change", () => withBakery(async ({ api }) => {
  const { businessDate, dayPath } = await confirmMorning(api);
  const sold = sale(1);
  await expectStatus(api, `${dayPath}/production-draft`, 200, draft(1));
  await expectStatus(api, `${dayPath}/sales`, 200, sold);
  await expectStatus(api, `/closing/${businessDate}`, 200, closing({ [bread]: { stored: 3 }, [cheese]: { stored: 8 } }));
  const history = [{ businessDate: "2024-01-01", soldUnits: 1, stockout: false, unmetUnits: null }];
  const changes: [path: string, body: object, method?: string][] = [
    [`morning/${bread}`, { expectedUnits: 4, units: 3 }, "PUT"], ["sales", sale(1)], [`sales/${sold.id}`, {}, "DELETE"],
    [`sale-sources/${bread}/${sold.id}`, { portions: [{ lotId: "opening", units: 1 }] }, "PUT"],
    ["stockout", { productCode: bread, unmetUnits: 5 }], ["history", { productCode: bread, history }], ["forecast", { productCode: bread, units: 5 }],
    ["production-draft", draft(2, 1)], ["production-close", { productCode: bread }], ["production-stage", stage()],
  ];
  for (const [path, body, method] of changes) await refused(api, `${dayPath}/${path}`, /Hari sudah ditutup/, body, method);
  await refused(api, "/catalog", /Mulai hari baru/, { code: "PIA", name: "Pia", kind: "Manis", variety: "", unitsPerTray: 8, openingUnits: 2, openingCostIdr: null, recipe: [] });
}, true));

test("a day cannot be closed while its morning stock was not counted", () => withBakery(async ({ api }) => {
  const { businessDate } = await api.get<OperationDay>("/operation-days/current");
  await refused(api, `/closing/${businessDate}`, /Konfirmasi stok pagi/, closing({ [bread]: {}, [cheese]: {} }));
}, true));

test("a sale keeps its amount and its lots when the origin is corrected, and bread on the shelf is no stock-out", () => withBakery(async ({ api }) => {
  const { dayPath } = await confirmMorning(api);
  const sold = sale(2);
  await expectStatus(api, `${dayPath}/sales`, 200, sold);
  const path = `${dayPath}/sale-sources/${bread}`;
  const before = await api.get<SaleSources>(path);
  for (const units of [1, 3]) await refused(api, `${path}/${sold.id}`, /Asal roti/, { portions: [{ lotId: "opening", units }] }, "PUT");
  assert.deepEqual(await api.get<SaleSources>(path), before);
  await refused(api, `${dayPath}/stockout`, /masih punya stok/, { productCode: bread, unmetUnits: 5 });
}, true));

test("a stage needs a free oven, an open plan and a price for every material", () => withBakery(async ({ api, pool }) => {
  const { dayPath } = await confirmMorning(api);
  const path = `${dayPath}/production-stage`;
  const profile = await api.get<BakeryProfile>("/profile");
  await expectStatus(api, `${dayPath}/production-draft`, 200, draft(3));
  await pool.query("UPDATE materials SET cost_per_kg_idr = NULL WHERE code = 'COKELAT'");
  await refused(api, path, /Lengkapi harga/, stage());
  await expectStatus(api, "/inventory/materials/COKELAT/price", 200, { costPerKgIdr: 75_000 }, "PUT");
  await expectStatus(api, path, 200, stage());
  await expectStatus(api, "/profile", 200, { ...profile, trayCapacity: 1 }, "PUT");
  await refused(api, path, /kapasitas oven/, stage());
  await expectStatus(api, "/profile", 200, { ...profile, version: undefined }, "PUT");
  await expectStatus(api, `${dayPath}/production-close`, 200, { productCode: bread });
  await refused(api, path, /rencana sudah ditutup/, stage());
  await refused(api, `${dayPath}/production-draft`, /tidak dapat diubah/, { acknowledgeShortage: false, selections: [{ productCode: bread, trays: 5, previousTrays: 3, usedTrays: 1 }] });
}, true));

test("the oldest bread is discarded first and the newest is stored", () => withBakery(async ({ api, pool }) => {
  const { businessDate, dayPath } = await confirmMorning(api);
  await expectStatus(api, `${dayPath}/production-draft`, 200, draft(1));
  await expectStatus(api, `${dayPath}/production-stage`, 200, stage());
  await expectStatus(api, `/closing/${businessDate}`, 200, closing({ [bread]: { discarded: 2, redirected: 3, processed: 4, stored: 7 }, [cheese]: { stored: 8 } }));
  const { rows } = await pool.query(
    "SELECT source, discarded_units, redirected_units, processed_units, stored_units FROM bread_lots WHERE product_code = $1 ORDER BY source", [bread]);
  assert.deepEqual(rows, [
    { source: "opening", discarded_units: 2, redirected_units: 2, processed_units: 0, stored_units: 0 },
    { source: "production", discarded_units: 0, redirected_units: 1, processed_units: 4, stored_units: 7 },
  ]);
  await refused(api, "/catalog/OLH-KRG", /Satuan tidak bisa diubah/, { name: "Roti Kering", kind: "Olahan", variety: "", unitsPerTray: 1, openingUnits: 0, recipe: [], stockUnit: "porsi" }, "PUT");
}, true));

test("a day without the bread does not count for its forecast, and seven days leave nothing to type", () => withBakery(async ({ api, pool }) => {
  const { businessDate, dayPath } = await confirmMorning(api);
  await refused(api, `${dayPath}/forecast`, /Riwayat sudah cukup/, { productCode: bread, units: 5 });
  const [before] = (await api.get<ForecastDay>("/forecast")).products;
  await pool.query("INSERT INTO production_days (bakery_id, business_date, closed_at) VALUES ($1, $2::date - 20, now()), ($1, $2::date + 1, NULL)", [planningBakery, businessDate]);
  await pool.query("UPDATE production_days SET closed_at = now() WHERE business_date = $1", [businessDate]);
  await pool.query("UPDATE daily_product_results SET opening_units = 0, morning_units = 0 WHERE business_date = $1", [businessDate]);
  await pool.query(`INSERT INTO daily_product_results (bakery_id, business_date, product_code, morning_units, produced_units, sold_units)
    VALUES ($1, $2, $3, 0, 0, 0)`, [planningBakery, dayAfter(businessDate), bread]);
  const [after] = (await api.get<ForecastDay>("/forecast")).products;
  assert.deepEqual([after.wma, after.history.at(-1)?.businessDate], [before.wma, before.history.at(-1)?.businessDate]);
}, true));

test("an expired session, another website and a shop reach nothing they should not", () => withBakery(async ({ api, base, pool }) => {
  const admin = await signInSuperadmin(pool, base);
  const today = "2099-01-01";
  const { id } = await (await expectStatus(admin, "/site/announcements", 201, { message: "Libur", firstDay: today, lastDay: today })).json();
  await expectStatus(api, `/site/announcements/${id}`, 403, {}, "DELETE");
  const headers = { "Content-Type": "application/json", "Sec-Fetch-Site": "cross-site" };
  assert.equal((await fetch(`${base}/session/logout`, { method: "POST", headers, body: "{}" })).status, 403);
  await pool.query("UPDATE workspace_sessions SET expires_at = now()");
  await expectStatus(api, "/profile", 401);
}));

test("one visitor can ask for ten codes in a quarter of an hour", () => withBakery(async ({ base }) => {
  const visitor = apiClient(base, "");
  const register = (index: number) => ({ email: `toko${index}@example.test`, username: `toko.${index}`, password: "kata-sandi-toko" });
  for (let index = 0; index < 10; index += 1) await expectStatus(visitor, "/registration", 202, register(index));
  await expectStatus(visitor, "/registration", 429, register(10));
}));
