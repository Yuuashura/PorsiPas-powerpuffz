import assert from "node:assert/strict";
import { test } from "node:test";
import { forecastDemand, meanErrors, FORECAST_HISTORY_DAYS, type DemandRecord } from "../shared/forecast";
import { batchChoices } from "../shared/planning";
import { dayAfter } from "../shared/operations";

/**
 * The proposal promises to compare WMA with SMA. The forecast page does so with the records of the shop itself. This demand is
 * made up, so the numbers show how both methods behave and say nothing about what a real shop would save. docs/perhitungan.md explains them.
 */
const days = 35;
const everyDay = (demandOn: (day: number) => number) => Array.from({ length: days }, (_, day) => demandOn(day));
const rising = everyDay((day) => 60 + 2 * day);
const steady = everyDay((day) => 80 + [0, 4, -3, 2, -5, 3, -1, 5, -4][day % 9]);
const busyWeekends = everyDay((day) => [70, 72, 74, 78, 88, 112, 104][day % 7]);

function recordsOf(demand: number[]) {
  const records: DemandRecord[] = [];
  let businessDate = "2026-01-01";
  for (const soldUnits of demand) {
    records.push({ businessDate, soldUnits, stockout: false, unmetUnits: null });
    businessDate = dayAfter(businessDate);
  }
  return records;
}

/** Forecasts every day from the days before it, the way the app does. */
function forecastEach(demand: number[]) {
  const records = recordsOf(demand);
  return demand.slice(FORECAST_HISTORY_DAYS).map((actual, index) => {
    const { wma, sma } = forecastDemand(records.slice(0, index + FORECAST_HISTORY_DAYS), null);
    assert.ok(wma !== null && sma !== null);
    return { actual, wma, sma };
  });
}

test("WMA follows a trend more closely than SMA, and neither knows that weekends are busier", () => {
  const errorsOn = (demand: number[]) => {
    const errors = meanErrors(recordsOf(demand));
    return errors && [errors.days, errors.wma.toFixed(2), errors.sma.toFixed(2)];
  };
  assert.deepEqual(errorsOn(rising), [28, "6.00", "8.00"]);
  assert.deepEqual(errorsOn(steady), [28, "3.46", "3.18"]);
  assert.deepEqual(errorsOn(busyWeekends), [28, "15.59", "13.63"]);
});

test("only days with seven records before them and a known demand are compared", () => {
  const records = recordsOf([71, 74, 77, 80, 83, 86, 89, 90, 100]);
  assert.equal(meanErrors(records.slice(0, 7)), null);
  // The eighth day was forecast as 83 and 80 and turned out to be 90.
  assert.deepEqual(meanErrors(records.slice(0, 8)), { days: 1, wma: 7, sma: 10 });
  assert.deepEqual(meanErrors([...records.slice(0, 8)].reverse()), { days: 1, wma: 7, sma: 10 });
  const soldOut = { ...records[7], stockout: true };
  assert.equal(meanErrors([...records.slice(0, 7), soldOut]), null);
  assert.deepEqual(meanErrors([...records.slice(0, 7), { ...soldOut, soldUnits: 85, unmetUnits: 5 }]), { days: 1, wma: 7, sma: 10 });
  assert.equal(meanErrors([...records.slice(0, 7), soldOut, records[8]])?.days, 1);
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
