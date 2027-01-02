import type { Product } from "./contracts";

export const FORECAST_HISTORY_DAYS = 7;
/** How many of the latest days both averages are tested on. */
export const TESTED_FORECAST_DAYS = 7;
export const EARLIEST_HISTORY_DATE = "2000-01-01";

export type DemandRecord = {
  businessDate: string;
  soldUnits: number;
  stockout: boolean;
  unmetUnits: number | null;
};

type ForecastRecord = DemandRecord & {
  demandUnits: number;
  incomplete: boolean;
  weight: number;
};

const inOrder = (records: DemandRecord[]) =>
  [...records].sort((first, second) => first.businessDate.localeCompare(second.businessDate));

export function forecastDemand(records: DemandRecord[], manualUnits: number | null) {
  const history = inOrder(records)
    .slice(-FORECAST_HISTORY_DAYS)
    .map((record, index): ForecastRecord => ({
      ...record,
      demandUnits: record.soldUnits + (record.unmetUnits ?? 0),
      incomplete: record.stockout && record.unmetUnits === null,
      weight: index + 1,
    }));
  if (history.length < FORECAST_HISTORY_DAYS) {
    return { history, wma: null, sma: null, estimateUnits: manualUnits };
  }

  const totals = history.reduce((sum, { demandUnits, weight }) => ({
    demand: sum.demand + demandUnits,
    weighted: sum.weighted + demandUnits * weight,
    weights: sum.weights + weight,
  }), { demand: 0, weighted: 0, weights: 0 });
  const wma = totals.weighted / totals.weights;
  const sma = totals.demand / history.length;
  return { history, wma, sma, estimateUnits: Math.round(wma) };
}

/**
 * How many breads each average was off (MAE, mean absolute error). Every day that has seven records before it is forecast from
 * those alone and then compared with its real demand. Null while no day can be tested yet.
 */
export function meanErrors(records: DemandRecord[]) {
  const days = inOrder(records);
  const errors = days.slice(FORECAST_HISTORY_DAYS).flatMap(({ soldUnits, stockout, unmetUnits }, index) => {
    const { wma, sma } = forecastDemand(days.slice(index, index + FORECAST_HISTORY_DAYS), null);
    // A day that sold out without a count hides its real demand, so there is nothing to compare with.
    if (wma === null || sma === null || (stockout && unmetUnits === null)) return [];
    const demandUnits = soldUnits + (unmetUnits ?? 0);
    return [{ wma: Math.abs(wma - demandUnits), sma: Math.abs(sma - demandUnits) }];
  });
  if (!errors.length) return null;
  const mean = (method: "wma" | "sma") => errors.reduce((sum, error) => sum + error[method], 0) / errors.length;
  return { days: errors.length, wma: mean("wma"), sma: mean("sma") };
}

export type MeanErrors = NonNullable<ReturnType<typeof meanErrors>>;
export type DemandForecast = Product & ReturnType<typeof forecastDemand> & {
  manualUnits: number | null;
  meanErrors: MeanErrors | null;
  /** The first day this product has in the app. Old sales are copied from before it. */
  firstDay: string;
};
export type ForecastDay = { businessDate: string; closed: boolean; products: DemandForecast[] };
