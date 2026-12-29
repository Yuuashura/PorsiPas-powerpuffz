import type { Product } from "./contracts";

export const FORECAST_HISTORY_DAYS = 7;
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

export function forecastDemand(records: DemandRecord[], manualUnits: number | null) {
  const history = [...records]
    .sort((first, second) => first.businessDate.localeCompare(second.businessDate))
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

export type DemandForecast = Product & ReturnType<typeof forecastDemand> & { manualUnits: number | null };
export type ForecastDay = { businessDate: string; closed: boolean; products: DemandForecast[] };
