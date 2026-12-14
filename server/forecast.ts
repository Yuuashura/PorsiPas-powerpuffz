import type { Pool, PoolClient } from "pg";
import type { Product } from "../shared/contracts";
import { FORECAST_HISTORY_DAYS, forecastDemand, type DemandRecord, type ForecastDay } from "../shared/forecast";
import { dayError, withLockedDay } from "./day-transaction";

type ForecastRow = Product & {
  businessDate: string;
  closed: boolean;
  manualUnits: number | null;
  history: DemandRecord[];
};

export async function readForecasts(
  database: Pool | PoolClient, bakeryId: string, date?: string, productCode?: string,
): Promise<ForecastDay | null> {
  const { rows } = await database.query<ForecastRow>(
    `SELECT d.business_date::text AS "businessDate", d.closed_at IS NOT NULL AS closed,
            p.code, p.name, p.kind, p.variety, p.photo_index AS "photoIndex", p.photo_data AS "photoData",
            COALESCE(r.manual_forecast_units, plan.forecast_units) AS "manualUnits",
            COALESCE(history.records, '[]'::jsonb) AS history
     FROM daily_product_results r
     JOIN production_days d USING (bakery_id, business_date)
     JOIN products p ON (p.bakery_id, p.code) = (r.bakery_id, r.product_code)
     LEFT JOIN production_plan plan ON (plan.bakery_id, plan.business_date, plan.product_code)
       = (r.bakery_id, r.business_date, r.product_code)
     LEFT JOIN LATERAL (
       SELECT jsonb_agg(jsonb_build_object('businessDate', entry.business_date::text,
                'soldUnits', entry.sold_units, 'stockout', entry.stockout_at IS NOT NULL,
                'unmetUnits', entry.unmet_units)) AS records
       FROM (
         SELECT past.business_date, past.sold_units, past.stockout_at, past.unmet_units
         FROM daily_product_results past JOIN production_days previous USING (bakery_id, business_date)
         WHERE past.bakery_id = r.bakery_id AND past.product_code = r.product_code
           AND past.business_date < r.business_date AND previous.closed_at IS NOT NULL
           AND past.morning_confirmed_at IS NOT NULL
           AND (past.morning_units > 0 OR past.produced_units > 0 OR past.stockout_at IS NOT NULL)
         ORDER BY past.business_date DESC LIMIT $4
       ) AS entry
     ) history ON true
     WHERE r.bakery_id = $1 AND r.business_date = COALESCE(
       $2::date, (SELECT max(business_date) FROM production_days WHERE bakery_id = $1)
     ) AND ($3::text IS NULL OR r.product_code = $3)
     ORDER BY p.photo_index, p.code`,
    [bakeryId, date ?? null, productCode ?? null, FORECAST_HISTORY_DAYS],
  );
  if (!rows.length) return null;
  const { businessDate, closed } = rows[0];
  const products = rows.map(({ code, name, kind, variety, photoIndex, photoData, manualUnits, history }) => ({
    code, name, kind, variety, photoIndex, photoData, manualUnits, ...forecastDemand(history, manualUnits),
  }));
  return { businessDate, closed, products };
}

export function saveManualForecast(pool: Pool, bakeryId: string, date: string, code: string, units: number) {
  return withLockedDay(pool, bakeryId, date, async (client, closed) => {
    if (closed) return dayError(409, "Hari sudah ditutup.");
    const day = await readForecasts(client, bakeryId, date, code);
    const product = day?.products[0];
    if (!product) return dayError(404, "Produk tidak ditemukan pada hari ini.");
    if (product.wma !== null) return dayError(409, "Riwayat sudah cukup untuk memakai perkiraan otomatis.");
    await client.query(
      `UPDATE daily_product_results SET manual_forecast_units = $4
       WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3`,
      [bakeryId, date, code, units],
    );
    return { status: 200 };
  });
}
