import assert from "node:assert/strict";
import { test } from "node:test";
import { forecastDemand, FORECAST_HISTORY_DAYS, type DemandRecord } from "../shared/forecast";
import { batchChoices } from "../shared/planning";
import { dayAfter } from "../shared/operations";

/**
 * The proposal promises to compare WMA with SMA. This demand is made up, so the numbers show how both methods behave.
 * They say nothing about what a real shop would save. docs/perhitungan.md explains the results.
 */
const days = 35;
const everyDay = (demandOn: (day: number) => number) => Array.from({ length: days }, (_, day) => demandOn(day));
const rising = everyDay((day) => 60 + 2 * day);
const steady = everyDay((day) => 80 + [0, 4, -3, 2, -5, 3, -1, 5, -4][day % 9]);
const busyWeekends = everyDay((day) => [70, 72, 74, 78, 88, 112, 104][day % 7]);

/** Forecasts every day from the days before it, the way the app does. */
function forecastEach(demand: number[]) {
  const records: DemandRecord[] = [];
  let businessDate = "2026-01-01";
  for (const soldUnits of demand) {
    records.push({ businessDate, soldUnits, stockout: false, unmetUnits: null });
    businessDate = dayAfter(businessDate);
  }
  return demand.slice(FORECAST_HISTORY_DAYS).map((actual, index) => {
    const { wma, sma } = forecastDemand(records.slice(0, index + FORECAST_HISTORY_DAYS), null);
    assert.ok(wma !== null && sma !== null);
    return { actual, wma, sma };
  });
}

function meanAbsoluteErrors(demand: number[]) {
  const forecasts = forecastEach(demand);
  const errorOf = (method: "wma" | "sma") =>
    Math.round(100 * forecasts.reduce((sum, day) => sum + Math.abs(day[method] - day.actual), 0) / forecasts.length) / 100;
  return { wma: errorOf("wma"), sma: errorOf("sma") };
}

test("WMA follows a trend more closely than SMA, and neither knows that weekends are busier", () => {
  assert.deepEqual(meanAbsoluteErrors(rising), { wma: 6, sma: 8 });
  assert.deepEqual(meanAbsoluteErrors(steady), { wma: 3.46, sma: 3.18 });
  assert.deepEqual(meanAbsoluteErrors(busyWeekends), { wma: 15.59, sma: 13.63 });
});

test("planning by the forecast leaves less surplus than a fixed amount that serves as many buyers", () => {
  const forecasts = forecastEach(rising);
  const demand = forecasts.reduce((sum, { actual }) => sum + actual, 0);
  const bake = (planned: (day: (typeof forecasts)[number]) => number) => forecasts.reduce((total, day) => {
    const units = planned(day);
    return { served: total.served + Math.min(units, day.actual), surplus: total.surplus + Math.max(0, units - day.actual) };
  }, { served: 0, surplus: 0 });
  const fullTrays = (need: number) =>
    Math.max(...batchChoices({ forecastUnits: Math.round(need), soldUnits: 0, availableUnits: 0, unitsPerTray: 12 }).map(({ produced }) => produced));

  const byForecast = bake(({ wma }) => fullTrays(wma));
  let fixedUnits = 0;
  while (bake(() => fixedUnits).served < byForecast.served) fixedUnits += 12;
  assert.equal(fixedUnits, 120);
  assert.equal(Math.round(100 * byForecast.served / demand), 98);
  assert.deepEqual([byForecast.surplus, bake(() => fixedUnits).surplus], [28, 552]);
});
