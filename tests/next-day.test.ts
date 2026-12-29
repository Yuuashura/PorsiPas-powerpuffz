import assert from "node:assert/strict";
import { test } from "node:test";
import type { Pool } from "pg";
import { emptyAllocation, type ClosingData } from "../shared/closing";
import { dayAfter, openableDays, type OperationDay } from "../shared/operations";
import { bread, expectStatus, planningBakery, withBakery, type Api } from "./harness";

/** The example shop is open today. This moves its day back, as if nobody used the app since. */
async function openedDaysAgo(pool: Pool, days: number) {
  const { rows: [{ moved }] } = await pool.query<{ moved: string }>(
    `INSERT INTO production_days (bakery_id, business_date) SELECT bakery_id, business_date - $2::int FROM production_days WHERE bakery_id = $1
     RETURNING business_date::text AS moved`, [planningBakery, days]);
  await pool.query("UPDATE daily_product_results SET business_date = $2 WHERE bakery_id = $1", [planningBakery, moved]);
  await pool.query("DELETE FROM production_days WHERE bakery_id = $1 AND business_date > $2", [planningBakery, moved]);
  return moved;
}

async function confirmAndClose(api: Api, businessDate: string) {
  const { products } = await api.get<OperationDay>("/operation-days/current");
  await expectStatus(api, `/operation-days/${businessDate}/morning`, 200, {
    counts: products.map(({ code, openingUnits }) => ({ productCode: code, units: openingUnits })),
  });
  await expectStatus(api, `/closing/${businessDate}`, 200, {
    selections: products.map(({ code, openingUnits }) => ({
      productCode: code, targetCode: null, allocation: { ...emptyAllocation(), stored: openingUnits },
    })),
  });
}

test("the next day is offered alone unless the shop stayed closed for longer", () => {
  assert.deepEqual(openableDays("2026-12-31", "2026-12-31"), ["2027-01-01"], "closing at night may open tomorrow already");
  assert.deepEqual(openableDays("2026-12-31", "2027-01-01"), ["2027-01-01"]);
  assert.deepEqual(openableDays("2026-02-27", "2026-03-02"), ["2026-02-28", "2026-03-02"]);
});

test("days without business are skipped, and the stored bread is still checked with its own cost", () => withBakery(async ({ api, pool }) => {
  const closedDate = await openedDaysAgo(pool, 4);
  await confirmAndClose(api, closedDate);
  const path = `/operation-days/${closedDate}/next`;
  const [following, today] = await api.get<string[]>(path);
  assert.equal(following, dayAfter(closedDate));

  for (const nextDate of [undefined, "besok", closedDate, dayAfter(following), dayAfter(today)]) {
    await expectStatus(api, path, 400, { nextDate });
  }
  await expectStatus(api, path, 200, { nextDate: today });
  await expectStatus(api, path, 200, { nextDate: today });
  await expectStatus(api, path, 409, { nextDate: following });
  const day = await api.get<OperationDay>("/operation-days/current");
  assert.equal(day.businessDate, today, "a second device cannot open another day");
  assert.deepEqual(day.products.map(({ openingUnits, carriedOver }) => [openingUnits, carriedOver]), [[4, true], [8, true]]);

  await expectStatus(api, `/operation-days/${today}/morning`, 200, {
    counts: day.products.map(({ code }) => ({ productCode: code, units: code === bread ? 1 : 0 })),
  });
  const { items } = await api.get<ClosingData>("/closing");
  assert.deepEqual(items.map(({ morningWasteUnits, morningWasteCostIdr }) => [morningWasteUnits, morningWasteCostIdr]), [[3, 3 * 1792], [8, 8 * 2300]]);
}, true));
