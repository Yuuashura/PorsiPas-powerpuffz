import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { Pool } from "pg";
import type { PlanningCatalogData } from "../shared/catalog";
import type { DashboardData } from "../shared/dashboard";
import type { DemandRecord, ForecastDay } from "../shared/forecast";
import { emptyAllocation } from "../shared/closing";
import { dayAfter, type OperationDay } from "../shared/operations";
import { newHistoryRow, recordedDays } from "../src/features/planning-flow/forecast/history-draft";
import { nextDailyAction } from "../src/features/planning-flow/next-action";
import {
  apiClient, bread, expectStatus, planningBakery, signIn, signInSuperadmin, withBakery, type Api,
} from "./harness";

/** A bakery the superadmin just registered, with nothing in it yet. */
async function emptyBakery(pool: Pool, base: string) {
  const credentials = { email: "new@example.test", password: randomUUID() };
  await expectStatus(await signInSuperadmin(pool, base), "/accounts", 201, { ...credentials, name: "Bakery Baru" });
  return signIn(base, credentials);
}

const nextPath = async (api: Api) => nextDailyAction(await api.get<DashboardData>("/dashboard")).path;

/** Fills in the oven, one material and one product with three breads on the shelf. */
async function setUpShop(api: Api) {
  await expectStatus(api, "/profile", 200, {
    name: "Bakery Pagi", timezone: "Asia/Jakarta", openingTime: "07:00", closingTime: "16:00", trayCapacity: 6,
  }, "PUT");
  await expectStatus(api, "/inventory/materials", 201, { code: "TEPUNG", name: "Tepung", stockGrams: 8000, costPerKgIdr: 12000 });
  await expectStatus(api, "/catalog", 201, {
    code: bread, name: "Roti Toko Baru", kind: "Manis", variety: "", unitsPerTray: 12,
    openingUnits: 3, openingCostIdr: 500, recipe: [{ materialCode: "TEPUNG", gramsPerTray: 400 }],
  });
  const { businessDate, products } = await api.get<OperationDay>("/operation-days/current");
  assert.equal(products[0].openingUnits, 3);
  return { businessDate, dayPath: `/operation-days/${businessDate}` };
}

test("a new account starts with an empty catalog and is led to its settings", () => withBakery(async ({ base, pool }) => {
  const account = await emptyBakery(pool, base);
  await expectStatus(apiClient(base, ""), "/forecast", 401);
  assert.deepEqual((await account.get<PlanningCatalogData>("/catalog")).products, []);
  const dashboard = await account.get<DashboardData>("/dashboard");
  assert.deepEqual(dashboard.setup, { trayCapacity: null, hasMaterials: false, hasRecipes: false });
  assert.equal(nextDailyAction(dashboard).path, "/pengaturan");
  await expectStatus(account, "/shifts/start", 404, {});
}));

test("changing a product replaces its recipe and keeps the opening stock of the day", () => withBakery(async ({ base, pool }) => {
  const account = await emptyBakery(pool, base);
  await setUpShop(account);
  await expectStatus(account, `/catalog/${bread}`, 200, {
    name: "Roti Pagi", kind: "Manis", variety: "", unitsPerTray: 12, openingUnits: 0, recipe: [],
  }, "PUT");
  const [updated] = (await account.get<PlanningCatalogData>("/catalog")).products;
  assert.equal(updated.name, "Roti Pagi");
  assert.deepEqual(updated.recipe, []);
  assert.equal((await account.get<OperationDay>("/operation-days/current")).products[0].openingUnits, 3);
}));

/** Seven days that sum up to 71, 74, 77, 80, 83, 86 and 89, with the three kinds of sold-out days at the start. */
function demandHistory(): DemandRecord[] {
  const history: DemandRecord[] = [71, 74, 77, 80, 83, 86, 89].map((soldUnits, index) => ({
    businessDate: `2024-11-${String(index * 2 + 1).padStart(2, "0")}`, soldUnits, stockout: false, unmetUnits: null,
  }));
  history[0] = { ...history[0], stockout: true, unmetUnits: null };
  history[1] = { ...history[1], soldUnits: 70, stockout: true, unmetUnits: 4 };
  history[2] = { ...history[2], stockout: true, unmetUnits: 0 };
  return history;
}

test("a new shop forecasts by hand until it has seven days of sales", () => withBakery(async ({ base, pool }) => {
  const account = await emptyBakery(pool, base);
  const { businessDate, dayPath } = await setUpShop(account);
  assert.equal(await nextPath(account), "/stok-pagi");
  await expectStatus(account, `${dayPath}/morning`, 200, { counts: [{ productCode: bread, units: 3 }] });
  assert.equal(await nextPath(account), "/perkiraan");
  const history = demandHistory();
  const historyPath = `${dayPath}/history`;
  await expectStatus(account, historyPath, 400, { productCode: bread, history: [history[0], history[0]] });
  await expectStatus(account, historyPath, 400, { productCode: bread, history: [{ ...history[0], businessDate }] });
  await expectStatus(account, historyPath, 200, { productCode: bread, history: history.slice(0, 6) });
  await expectStatus(account, `${dayPath}/forecast`, 200, { productCode: bread, units: 100 });
  assert.equal((await account.get<ForecastDay>("/forecast")).products[0].estimateUnits, 100);
  await expectStatus(account, historyPath, 200, { productCode: bread, history: history.slice(6) });
  const [forecast] = (await account.get<ForecastDay>("/forecast")).products;
  assert.deepEqual([forecast.wma, forecast.sma, forecast.meanErrors], [83, 80, null]);
  assert.equal(await nextPath(account), "/rencana-produksi");
  assert.deepEqual(forecast.history.slice(0, 3).map(({ incomplete, unmetUnits }) => [incomplete, unmetUnits]),
    [[true, null], [false, 4], [false, 0]]);

  // With older records the averages can be tested on the latest days. Demand rose by 3 a day, so WMA was 9 off and SMA 12.
  const older = Array.from({ length: 14 }, (_, index) => ({
    businessDate: `2024-10-${String(index + 1).padStart(2, "0")}`, soldUnits: 29 + index * 3, stockout: false, unmetUnits: null,
  }));
  for (const batch of [older.slice(0, 7), older.slice(7)]) await expectStatus(account, historyPath, 200, { productCode: bread, history: batch });
  const [tested] = (await account.get<ForecastDay>("/forecast")).products;
  assert.deepEqual([tested.wma, tested.history.length], [83, 7]);
  assert.deepEqual(tested.meanErrors, { days: 6, wma: 9, sma: 12 }, "one of the latest seven days sold out without a count");
}));

test("old sales are suggested from before the first day of a bread, also when that day left nothing to forecast from", () => withBakery(async ({ base, pool }) => {
  const account = await emptyBakery(pool, base);
  const { businessDate, dayPath } = await setUpShop(account);
  await expectStatus(account, `${dayPath}/morning`, 200, { counts: [{ productCode: bread, units: 0 }] });
  await expectStatus(account, `/closing/${businessDate}`, 200, { selections: [{ productCode: bread, targetCode: null, allocation: emptyAllocation() }] });
  const nextDate = dayAfter(businessDate);
  await expectStatus(account, `${dayPath}/next`, 200, { nextDate });

  const [product] = (await account.get<ForecastDay>("/forecast")).products;
  assert.deepEqual([product.history.length, product.firstDay], [0, businessDate]);
  const saveDay = (day: string, status: number) => expectStatus(account, `/operation-days/${nextDate}/history`, status, {
    productCode: bread, history: [{ businessDate: day, soldUnits: 10, stockout: false, unmetUnits: null }],
  });
  await saveDay(businessDate, 409);
  await saveDay(newHistoryRow([], recordedDays(product)).date, 200);
}));

test("catalog distinguishes an empty recipe from incomplete lines and prevents changing the product family", () =>
  withBakery(async ({ api, pool }) => {
    const product = {
      code: "GULA", name: "Roti Gula", kind: "Manis", variety: "", unitsPerTray: 6,
      openingUnits: 2, openingCostIdr: 0, recipe: [],
    };
    const line = { materialCode: "ADONAN", gramsPerTray: 600 };
    for (const recipe of [[line, line], [{ ...line, gramsPerTray: 0 }], [{ ...line, materialCode: "UNKNOWN" }]]) {
      await expectStatus(api, "/catalog", 400, { ...product, recipe });
    }
    await expectStatus(api, "/catalog", 201, product);
    const { rows } = await pool.query(
      "SELECT opening_units, unit_cost_idr FROM daily_product_results WHERE bakery_id = $1 AND product_code = $2",
      [planningBakery, product.code],
    );
    assert.equal(rows[0].opening_units, 2);
    assert.equal(Number(rows[0].unit_cost_idr), 0);
    assert.notEqual(rows[0].unit_cost_idr, null);
    const processed = { ...product, kind: "Olahan", openingUnits: 0, stockUnit: "porsi" };
    await expectStatus(api, "/catalog/GULA", 409, processed, "PUT");
    await expectStatus(api, "/catalog", 400, { ...processed, code: "PORSI", recipe: [line] });
    await expectStatus(api, "/catalog/GULA", 200, { ...product, recipe: [line] }, "PUT");
    const catalog = await api.get<PlanningCatalogData>("/catalog");
    assert.deepEqual(catalog.products.find(({ code }) => code === "GULA")?.recipe, [line]);
  }, true));

test("invalid profile changes and duplicate dates leave the account and forecasts unchanged", () =>
  withBakery(async ({ api }) => {
    const profile = await api.get<object>("/profile");
    await expectStatus(api, "/profile", 400, { ...profile, openingTime: "10:00", closingTime: "10:00" }, "PUT");
    await expectStatus(api, "/profile", 400, { ...profile, trayCapacity: 0 }, "PUT");
    assert.deepEqual(await api.get("/profile"), profile);
    const forecast = await api.get<ForecastDay>("/forecast");
    const row = { businessDate: "2024-11-05", soldUnits: 11, stockout: false, unmetUnits: null };
    for (const history of [[], [row, row], [{ ...row, unmetUnits: 1 }], [{ ...row, soldUnits: -1 }]]) {
      await expectStatus(api, `/operation-days/${forecast.businessDate}/history`, 400, { productCode: bread, history });
    }
    assert.deepEqual(await api.get("/forecast"), forecast);
  }, true));
