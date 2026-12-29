import type { Pool } from "pg";
import {
  withLatestStock, type ProductionReport, type ProductWithRawStockCount, type ReportProduct, type ReportShift,
} from "../../shared/shifts";
import { readDrying } from "./drying";

type ShiftReportRow = Omit<ReportShift, "products"> & {
  products: ProductWithRawStockCount<ReportProduct>[];
};
type ReportDayKey = [bakeryId: string, businessDate: string];

const stockReceipts = `SELECT a.material_code, a.after_grams - a.before_grams AS grams,
  COALESCE(a.business_date, (a.recorded_at AT TIME ZONE b.timezone)::date) AS business_date
  FROM material_stock_adjustments a JOIN bakeries b ON b.id = a.bakery_id
  WHERE a.bakery_id = $1 AND a.kind = 'receipt'`;

async function readShifts(pool: Pool, dayKey: ReportDayKey): Promise<ReportShift[]> {
  const { rows } = await pool.query<ShiftReportRow>(
    `WITH produced AS (
       SELECT shift_number, product_code, sum(produced_units)::float8 AS units
       FROM production_entries WHERE bakery_id = $1 AND business_date = $2
       GROUP BY shift_number, product_code
     ), figures AS (
       SELECT COALESCE(a.shift_number, c.shift_number) AS shift_number, p.name,
              p.code AS "productCode", COALESCE(a.units, 0) AS "producedUnits",
              COALESCE(c.drying_units, 0) AS "dryingUnits",
              CASE WHEN c.physical_units IS NOT NULL THEN jsonb_build_object(
                 'physicalUnits', c.physical_units, 'dryingUnits', c.drying_units
              ) END AS "stockCount"
       FROM produced a FULL JOIN (
         SELECT * FROM shift_stock_counts WHERE bakery_id = $1 AND business_date = $2
       ) c USING (shift_number, product_code)
       JOIN products p ON p.bakery_id = $1 AND p.code = COALESCE(a.product_code, c.product_code)
     )
     SELECT s.shift_number AS "shiftNumber", s.ended_at AS "endedAt", s.ending,
            COALESCE(jsonb_agg(to_jsonb(f) - 'shift_number' ORDER BY f.name, f."productCode")
                     FILTER (WHERE f."productCode" IS NOT NULL), '[]'::jsonb) AS products
     FROM production_shifts s LEFT JOIN figures f USING (shift_number)
     WHERE s.bakery_id = $1 AND s.business_date = $2
     GROUP BY s.bakery_id, s.business_date, s.shift_number ORDER BY s.shift_number`, dayKey,
  );
  return rows.map(({ products, ...shift }) => ({
    ...shift,
    products: products.map(withLatestStock),
  }));
}

function summarizeDailyProducts(shifts: ReportShift[]) {
  const totalsByProduct = new Map<string, ReportProduct>();
  for (const { products } of shifts) {
    for (const product of products) {
      const previousTotals = totalsByProduct.get(product.productCode);
      totalsByProduct.set(product.productCode, {
        ...product,
        producedUnits: (previousTotals?.producedUnits ?? 0) + product.producedUnits,
        dryingUnits: (previousTotals?.dryingUnits ?? 0) + product.dryingUnits,
        latestStock: product.latestStock ?? previousTotals?.latestStock ?? null,
      });
    }
  }
  return [...totalsByProduct.values()];
}

async function readLegacyProducts(pool: Pool, dayKey: ReportDayKey) {
  const { rows } = await pool.query<ReportProduct>(
    `SELECT p.code AS "productCode", p.name, r.produced_units AS "producedUnits",
            COALESCE(r.processed_units, 0) AS "dryingUnits",
            CASE WHEN r.stored_units IS NOT NULL THEN jsonb_build_object(
              'physicalUnits', r.remaining_units, 'carriedUnits', r.stored_units
            ) END AS "latestStock"
     FROM daily_product_results r JOIN products p ON (p.bakery_id, p.code) = (r.bakery_id, r.product_code)
     WHERE r.bakery_id = $1 AND r.business_date = $2 AND p.kind <> 'Olahan' ORDER BY p.name, p.code`, dayKey,
  );
  return rows;
}

export async function readProductionReport(pool: Pool, bakeryId: string, requestedDate?: string): Promise<ProductionReport> {
  const { rows } = await pool.query<{ date: string }>(
    `WITH receipts AS (${stockReceipts}), dates AS (
     SELECT business_date FROM production_days d WHERE bakery_id = $1 AND (
       EXISTS (SELECT 1 FROM production_shifts s WHERE (s.bakery_id, s.business_date) = (d.bakery_id, d.business_date))
       OR EXISTS (SELECT 1 FROM daily_product_results r WHERE (r.bakery_id, r.business_date) = (d.bakery_id, d.business_date))
       OR EXISTS (SELECT 1 FROM drying_batches b WHERE (b.bakery_id, b.business_date) = (d.bakery_id, d.business_date))
     ) UNION SELECT business_date FROM receipts
     ) SELECT business_date::text AS date FROM dates ORDER BY business_date DESC`, [bakeryId],
  );
  const dates = rows.map(({ date }) => date);
  const businessDate = requestedDate ?? dates[0];
  if (!dates.includes(businessDate)) return { dates, day: null };
  const dayKey: ReportDayKey = [bakeryId, businessDate];
  const [shifts, materials, batches, previousProducts] = await Promise.all([
    readShifts(pool, dayKey),
    pool.query<NonNullable<ProductionReport["day"]>["materials"][number]>(
      `WITH receipts AS (${stockReceipts}), received AS (
         SELECT material_code, sum(grams)::float8 AS grams FROM receipts WHERE business_date = $2 GROUP BY material_code
       )
       SELECT m.code AS "materialCode", m.name, COALESCE(r.grams, 0) AS "receivedGrams", u.used_grams AS "usedGrams"
       FROM materials m LEFT JOIN received r ON r.material_code = m.code
       LEFT JOIN daily_material_usage u ON (u.bakery_id, u.material_code) = (m.bakery_id, m.code) AND u.business_date = $2
       WHERE m.bakery_id = $1 AND (r.grams IS NOT NULL OR u.used_grams IS NOT NULL) ORDER BY m.name, m.code`, dayKey,
    ),
    readDrying(pool, bakeryId, businessDate),
    readLegacyProducts(pool, dayKey),
  ]);
  const products = shifts.length ? summarizeDailyProducts(shifts) : previousProducts;
  const legacyProducts = shifts.length ? previousProducts : [];
  return { dates, day: { businessDate, shifts, products, legacyProducts, materials: materials.rows, batches } };
}
