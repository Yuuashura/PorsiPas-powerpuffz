import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyAllocation, type ClosingData } from "../shared/closing";
import { dayAfter, type OperationDay } from "../shared/operations";
import { compareOutcomes, fulfilment, type DayOutcome, type ReportData } from "../shared/reports";
import { bread, expectStatus, planningBakery, withBakery } from "./harness";

function outcome(soldUnits: number, unmetUnits: number, surplusUnits: number, incomplete = false): DayOutcome {
  return { businessDate: "2026-12-30", soldUnits, demandUnits: soldUnits + unmetUnits, incomplete, surplusUnits, wasteUnits: 0 };
}

test("less surplus only counts as progress when the demand is met at least as well", () => {
  const previous = outcome(95, 5, 20);
  assert.deepEqual(compareOutcomes(outcome(96, 4, 12), previous), { surplusChange: -8, verdict: "better" });
  assert.deepEqual(compareOutcomes(outcome(90, 10, 2), previous), { surplusChange: -18, verdict: "less-served" });
  assert.deepEqual(compareOutcomes(outcome(95, 5, 20), previous), { surplusChange: 0, verdict: "same-or-more" });
  assert.equal(compareOutcomes(outcome(95, 0, 2, true), previous).verdict, "unknown", "a shortage of unknown size proves nothing");
  assert.equal(fulfilment(outcome(0, 0, 5)), null, "a day without demand has no share to compare");
});

test("the report lists the latest closed days of this bakery with waste from the morning and from closing", () => withBakery(async ({ api, pool }) => {
  const day = await api.get<OperationDay>("/operation-days/current");
  const path = `/operation-days/${day.businessDate}`;
  await expectStatus(api, `${path}/morning`, 200, { counts: day.products.map(({ code, openingUnits }) => ({ productCode: code, units: openingUnits })) });
  await expectStatus(api, `${path}/sales`, 200, { id: crypto.randomUUID(), productCode: bread, units: 4 });
  await expectStatus(api, `${path}/stockout`, 200, { productCode: bread, unmetUnits: 6 });
  assert.deepEqual((await api.get<ReportData>("/reports")).report?.recentDays, [], "an open day has no outcome yet");

  const close = async (businessDate: string, stored: number, discarded: number) => expectStatus(api, `/closing/${businessDate}`, 200, {
    selections: day.products.map(({ code }) => ({
      productCode: code, targetCode: null, allocation: { ...emptyAllocation(), ...code === bread ? {} : { stored, discarded } },
    })),
  });
  await close(day.businessDate, 6, 2);
  const first = { businessDate: day.businessDate, soldUnits: 4, demandUnits: 10, incomplete: false, surplusUnits: 8, wasteUnits: 2 };
  assert.deepEqual((await api.get<ReportData>("/reports")).report?.recentDays, [first]);

  const tomorrow = dayAfter(day.businessDate);
  await expectStatus(api, `${path}/next`, 200, { nextDate: tomorrow });
  await expectStatus(api, `/operation-days/${tomorrow}/morning`, 200, { counts: day.products.map(({ code }) => ({ productCode: code, units: code === bread ? 0 : 5 })) });
  const { items } = await api.get<ClosingData>("/closing");
  assert.equal(items.length, 2);
  await close(tomorrow, 5, 0);
  await pool.query("INSERT INTO production_days (bakery_id, business_date, closed_at) SELECT id, $2, now() FROM bakeries WHERE id <> $1", [planningBakery, day.businessDate]);
  const second = { businessDate: tomorrow, soldUnits: 0, demandUnits: 0, incomplete: false, surplusUnits: 5, wasteUnits: 1 };
  assert.deepEqual((await api.get<ReportData>("/reports")).report?.recentDays, [second, first]);
  assert.deepEqual((await api.get<ReportData>(`/reports/${day.businessDate}`)).report?.recentDays, [first], "an old report never looks ahead");
}, true));
