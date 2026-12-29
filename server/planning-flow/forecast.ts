import type { Pool, PoolClient } from "pg";
import type { Product } from "../../shared/contracts";
import { EARLIEST_HISTORY_DATE, FORECAST_HISTORY_DAYS, forecastDemand, type DemandRecord, type ForecastDay } from "../../shared/forecast";
import { isRecordedUnitCount } from "../../shared/shifts";
import { isBusinessDate } from "../http";
import { dayError, withLockedDay } from "./day-transaction";

const longDate = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" });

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
                'soldUnits', entry.sold_units, 'stockout', entry.stockout,
                'unmetUnits', entry.unmet_units)) AS records
       FROM (
         SELECT DISTINCT ON (business_date) business_date, sold_units, stockout, unmet_units
         FROM (
           SELECT past.business_date, past.sold_units, past.stockout_at IS NOT NULL AS stockout, past.unmet_units, 0 AS priority
           FROM daily_product_results past JOIN production_days previous USING (bakery_id, business_date)
           WHERE past.bakery_id = r.bakery_id AND past.product_code = r.product_code
             AND past.business_date < r.business_date AND previous.closed_at IS NOT NULL
             AND past.morning_confirmed_at IS NOT NULL
             AND (past.morning_units > 0 OR past.produced_units > 0 OR past.stockout_at IS NOT NULL)
           UNION ALL
           SELECT imported.business_date, imported.sold_units, imported.stockout, imported.unmet_units, 1
           FROM sales_history_imports imported
           WHERE imported.bakery_id = r.bakery_id AND imported.product_code = r.product_code
             AND imported.business_date < r.business_date
         ) candidates
         ORDER BY business_date DESC, priority LIMIT $4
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

function parseDemandRecord(row: Partial<DemandRecord> | null): DemandRecord | null {
  if (!row) return null;
  const { businessDate, soldUnits, stockout, unmetUnits } = row;
  if (!isBusinessDate(businessDate) || !isRecordedUnitCount(soldUnits) || typeof stockout !== "boolean") return null;
  if (unmetUnits !== null && (!stockout || !isRecordedUnitCount(unmetUnits))) return null;
  return { businessDate, soldUnits, stockout, unmetUnits };
}

/** Returns history that can be stored, or the reason it is refused. */
export function parseImportedHistory(input: unknown): DemandRecord[] | string {
  if (!Array.isArray(input) || !input.length || input.length > FORECAST_HISTORY_DAYS) {
    return `Isi 1 sampai ${FORECAST_HISTORY_DAYS} catatan penjualan.`;
  }
  const dates = new Set<string>();
  const history: DemandRecord[] = [];
  for (const row of input) {
    const record = parseDemandRecord(row);
    if (!record) return "Periksa tanggal dan jumlah penjualan pada setiap catatan.";
    if (record.businessDate < EARLIEST_HISTORY_DATE) return "Tanggal riwayat paling awal adalah 1 Januari tahun 2000.";
    if (dates.has(record.businessDate)) return "Satu tanggal tidak boleh diisi lebih dari sekali.";
    dates.add(record.businessDate);
    history.push(record);
  }
  return history;
}

export function saveImportedHistory(pool: Pool, bakeryId: string, businessDate: string, code: string, history: DemandRecord[]) {
  return withLockedDay(pool, bakeryId, businessDate, async (client, closed) => {
    if (closed) return dayError(409, "Hari sudah ditutup.");
    if (history.some((entry) => entry.businessDate >= businessDate)) return dayError(400, "Isi tanggal sebelum hari operasional ini.");
    const product = await readForecasts(client, bakeryId, businessDate, code);
    if (!product?.products.length) return dayError(404, "Produk tidak ditemukan pada hari ini.");
    const { rows: usedDates } = await client.query<{ businessDate: string }>(
      `SELECT business_date::text AS "businessDate" FROM daily_product_results
       WHERE bakery_id = $1 AND product_code = $2 AND business_date = ANY($3::date[]) ORDER BY business_date`,
      [bakeryId, code, history.map((entry) => entry.businessDate)],
    );
    if (usedDates.length) {
      const dates = usedDates.map(({ businessDate }) => longDate.format(new Date(businessDate)));
      return dayError(409, `Sudah ada catatan operasional pada ${dates.join(", ")}. Hapus tanggal itu dari riwayat.`);
    }
    await client.query(
      `INSERT INTO sales_history_imports (bakery_id, product_code, business_date, sold_units, stockout, unmet_units)
       SELECT $1, $2, "businessDate", "soldUnits", stockout, "unmetUnits"
       FROM jsonb_to_recordset($3::jsonb) AS entry("businessDate" date, "soldUnits" int, stockout boolean, "unmetUnits" int)
       ON CONFLICT (bakery_id, product_code, business_date) DO UPDATE
       SET sold_units = EXCLUDED.sold_units, stockout = EXCLUDED.stockout, unmet_units = EXCLUDED.unmet_units`,
      [bakeryId, code, JSON.stringify(history)],
    );
    return { status: 200 };
  });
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
