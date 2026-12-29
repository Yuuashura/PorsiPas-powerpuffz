import type { Pool, PoolClient } from "pg";
import {
  withLatestStock, type ProductionDashboard, type ShiftProduct, type ProductWithRawStockCount, type ShiftInfo,
} from "../../shared/shifts";
import { productFields } from "../catalog";
import { withBakeryTransaction } from "../database";

/** The first values of every query about one day, and about one shift of it. */
export type DayKey = [bakeryId: string, date: string];
export type ShiftKey = [...DayKey, shiftNumber: number];

const shiftFields = `shift_number AS "shiftNumber", revision, ended_at AS "endedAt", ending`;

export async function readProductionDayStatus(database: Pool | PoolClient, bakeryId: string) {
  const { rows: [productionDay] } = await database.query<{ businessDate: string; shift: ShiftInfo | null }>(
    `SELECT COALESCE(s.business_date, local.today)::text AS "businessDate",
            CASE WHEN s."shiftNumber" IS NOT NULL THEN to_jsonb(s) - 'business_date' END AS shift
     FROM (SELECT (now() AT TIME ZONE timezone)::date AS today FROM bakeries WHERE id = $1) local
     LEFT JOIN LATERAL (
       SELECT business_date, ${shiftFields} FROM production_shifts
       WHERE bakery_id = $1 AND (ended_at IS NULL OR business_date = local.today)
       ORDER BY (ended_at IS NULL) DESC, business_date DESC, shift_number DESC LIMIT 1
     ) s ON true`,
    [bakeryId],
  );
  return productionDay;
}

export async function readProductionDashboard(pool: Pool, bakeryId: string): Promise<ProductionDashboard> {
  const productionDay = await readProductionDayStatus(pool, bakeryId);
  const shiftNumber = productionDay.shift?.shiftNumber ?? 0;
  const [productRows, { rows: [dryingQueue] }] = await Promise.all([
    pool.query<ProductWithRawStockCount<ShiftProduct>>(
      `WITH produced AS (
         SELECT product_code, sum(produced_units)::float8 AS total,
                COALESCE(sum(produced_units) FILTER (WHERE shift_number = $3), 0)::float8 AS current
         FROM production_entries WHERE bakery_id = $1 AND business_date = $2 GROUP BY product_code
       ), last_count AS (
         SELECT DISTINCT ON (product_code) product_code, physical_units, drying_units
         FROM shift_stock_counts WHERE bakery_id = $1 AND business_date = $2 AND shift_number <= $3
         ORDER BY product_code, shift_number DESC
       )
       SELECT row_to_json(p) AS product, COALESCE(a.total, 0) AS "producedUnits",
              COALESCE(a.current, 0) AS "shiftProducedUnits",
              CASE WHEN c.product_code IS NOT NULL THEN jsonb_build_object('physicalUnits', c.physical_units,
                'dryingUnits', c.drying_units) END AS "stockCount"
       FROM (SELECT ${productFields} FROM products p WHERE p.bakery_id = $1 AND p.kind <> 'Olahan') p
       LEFT JOIN produced a ON a.product_code = p.code
       LEFT JOIN last_count c ON c.product_code = p.code
       ORDER BY p.name, p.code`,
      [bakeryId, productionDay.businessDate, shiftNumber],
    ),
    pool.query<{ pending: number }>(
      `SELECT count(*)::int AS pending FROM drying_batches
       WHERE bakery_id = $1 AND source_shift IS NOT NULL AND output_packages IS NULL`, [bakeryId],
    ),
  ]);
  const products = productRows.rows.map(withLatestStock);
  return { ...productionDay, products, pendingBatches: dryingQueue.pending };
}

export function startProductionDay(pool: Pool, bakeryId: string) {
  return withBakeryTransaction(pool, bakeryId, async (client) => {
    const { businessDate, shift } = await readProductionDayStatus(client, bakeryId);
    if (shift?.ending === "closing") return { status: 409, message: "Hari produksi sudah ditutup." };
    if (shift) return { status: 200 };
    await client.query(
      "INSERT INTO production_days (bakery_id, business_date) VALUES ($1, $2) ON CONFLICT DO NOTHING",
      [bakeryId, businessDate],
    );
    await client.query(
      "INSERT INTO production_shifts (bakery_id, business_date, shift_number) VALUES ($1, $2, 1)",
      [bakeryId, businessDate],
    );
    return { status: 201 };
  });
}

type ProductionEntry = { id: string; productCode: string; producedUnits: number };

export function recordProduction(pool: Pool, [bakeryId, businessDate, shiftNumber]: ShiftKey, entry: ProductionEntry) {
  return withBakeryTransaction(pool, bakeryId, async (client) => {
    const { id: productionEntryId, productCode, producedUnits } = entry;
    const { rows: [previousEntry] } = await client.query<{ same: boolean }>(
      `SELECT (business_date, shift_number, product_code, produced_units) = ($3::date, $4::int, $5, $6::int) AS same
       FROM production_entries WHERE bakery_id = $1 AND id = $2`,
      [bakeryId, productionEntryId, businessDate, shiftNumber, productCode, producedUnits],
    );
    if (previousEntry) return previousEntry.same ? { status: 200 } : { status: 409, message: "Catatan produksi ini sudah memiliki isi berbeda." };
    const activeShift = await client.query(
      `SELECT 1 FROM production_shifts WHERE bakery_id = $1 AND business_date = $2
       AND shift_number = $3 AND ended_at IS NULL`, [bakeryId, businessDate, shiftNumber],
    );
    if (!activeShift.rowCount) return { status: 409, message: "Shift sudah berakhir. Muat ulang untuk memilih shift aktif." };
    const insertedEntry = await client.query(
      `INSERT INTO production_entries (bakery_id, id, business_date, shift_number, product_code, produced_units)
       SELECT $1, $2, $3, $4, p.code, $6 FROM products p
       WHERE p.bakery_id = $1 AND p.code = $5 AND p.kind <> 'Olahan'`,
      [bakeryId, productionEntryId, businessDate, shiftNumber, productCode, producedUnits],
    );
    if (!insertedEntry.rowCount) return { status: 404, message: "Jenis roti produksi tidak ditemukan." };
    await client.query(
      `UPDATE production_shifts SET revision = revision + 1
       WHERE bakery_id = $1 AND business_date = $2 AND shift_number = $3`,
      [bakeryId, businessDate, shiftNumber],
    );
    return { status: 201 };
  });
}
