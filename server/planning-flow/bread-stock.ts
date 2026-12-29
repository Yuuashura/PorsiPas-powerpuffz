import type { Pool, PoolClient } from "pg";
import {
  restorePortions, takeFifo, validPortions, type BreadLot, type LotPortion, type RecordedSale, type SaleSources,
} from "../../shared/bread-stock";
import { emptyAllocation, type Allocation } from "../../shared/closing";
import { isOperationCount } from "../../shared/operations";
import { dayError, withLockedDay } from "./day-transaction";

export function parsePortions(input: unknown): LotPortion[] | null {
  if (!Array.isArray(input) || input.length > 100) return null;
  const portions: LotPortion[] = [];
  for (const entry of input) {
    const { lotId, units }: Partial<LotPortion> = entry ?? {};
    if (typeof lotId !== "string" || !lotId || lotId.length > 80 || !isOperationCount(units) || !units) return null;
    portions.push({ lotId, units });
  }
  return portions;
}

export async function readBreadLots(database: Pool | PoolClient, bakeryId: string, date: string, code?: string) {
  const { rows } = await database.query<BreadLot & { productCode: string }>(
    `WITH lots AS (
       SELECT id, product_code, origin_date, origin_at, source, available_units, unit_cost_idr FROM bread_lots
       WHERE bakery_id = $1 AND business_date = $2 AND ($3::text IS NULL OR product_code = $3)
     )
     SELECT id, origin_date::text AS "originDate", origin_at AS "originAt", source,
            available_units AS "availableUnits", unit_cost_idr AS "unitCostIdr", product_code AS "productCode" FROM lots
     UNION ALL
     SELECT 'legacy', r.business_date::text, r.business_date::timestamp AT TIME ZONE 'Asia/Jakarta',
            'legacy', r.remaining_units, r.unit_cost_idr, r.product_code FROM daily_product_results r
     WHERE r.bakery_id = $1 AND r.business_date = $2 AND ($3::text IS NULL OR r.product_code = $3) AND r.remaining_units > 0
       AND r.morning_confirmed_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM lots WHERE product_code = r.product_code)
     ORDER BY "originDate", "originAt", id`,
    [bakeryId, date, code ?? null],
  );
  return rows;
}

export async function ensureLegacyLot(client: PoolClient, bakeryId: string, date: string, code: string, lots: BreadLot[]) {
  const legacy = lots.find(({ id }) => id === "legacy");
  if (!legacy) return;
  await client.query(
    `INSERT INTO bread_lots (bakery_id, business_date, product_code, id, origin_date, origin_at, source, available_units, unit_cost_idr)
     VALUES ($1, $2, $3, 'legacy', $4, $5, 'legacy', $6, $7) ON CONFLICT DO NOTHING`,
    [bakeryId, date, code, legacy.originDate, legacy.originAt, legacy.availableUnits, legacy.unitCostIdr],
  );
}

/** Bread stored yesterday, oldest first, then stock that was entered by hand when the product was registered. */
export async function readMorningLots(client: PoolClient, bakeryId: string, date: string, code: string, openingUnits: number) {
  const { rows: stored } = await client.query<BreadLot>(
    `SELECT id, origin_date::text AS "originDate", origin_at AS "originAt", source,
            stored_units AS "availableUnits", unit_cost_idr AS "unitCostIdr"
     FROM bread_lots WHERE bakery_id = $1 AND business_date = $2::date - 1 AND product_code = $3 AND stored_units > 0
     ORDER BY origin_date, origin_at, id`, [bakeryId, date, code],
  );
  const enteredUnits = openingUnits - stored.reduce((sum, { availableUnits }) => sum + availableUnits, 0);
  if (enteredUnits <= 0) return stored;
  const { rows: entered } = await client.query<BreadLot>(
    `SELECT 'opening' AS id, business_date::text AS "originDate", business_date::timestamp AT TIME ZONE 'Asia/Jakarta' AS "originAt",
            'opening' AS source, $4::int AS "availableUnits", unit_cost_idr AS "unitCostIdr"
     FROM daily_product_results WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3`,
    [bakeryId, date, code, enteredUnits],
  );
  return [...stored, ...entered];
}

export async function storeMorningLots(client: PoolClient, bakeryId: string, date: string, code: string, lots: BreadLot[]) {
  for (const lot of lots.filter(({ availableUnits }) => availableUnits > 0)) {
    await client.query(
      `INSERT INTO bread_lots (bakery_id, business_date, product_code, id, origin_date, origin_at, source, available_units, unit_cost_idr)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [bakeryId, date, code, lot.id, lot.originDate, lot.originAt, lot.source, lot.availableUnits, lot.unitCostIdr],
    );
  }
}

export async function saveSalePortions(client: PoolClient, bakeryId: string, date: string, saleId: string, code: string,
  portions: LotPortion[], previous: LotPortion[] = [],
) {
  const previousUnits = new Map(previous.map(({ lotId, units }) => [lotId, units]));
  const nextUnits = new Map(portions.map(({ lotId, units }) => [lotId, units]));
  for (const id of new Set([...previousUnits.keys(), ...nextUnits.keys()])) {
    await client.query(
      `UPDATE bread_lots SET available_units = available_units + $5
       WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3 AND id = $4`,
      [bakeryId, date, code, id, (previousUnits.get(id) ?? 0) - (nextUnits.get(id) ?? 0)],
    );
  }
  await client.query("DELETE FROM sale_lot_sources WHERE bakery_id = $1 AND business_date = $2 AND sale_id = $3", [bakeryId, date, saleId]);
  await client.query(
    `INSERT INTO sale_lot_sources (bakery_id, business_date, sale_id, product_code, lot_id, units)
     SELECT $1, $2, $3, $4, line."lotId", line.units
     FROM jsonb_to_recordset($5::jsonb) AS line("lotId" text, units integer)`,
    [bakeryId, date, saleId, code, JSON.stringify(portions)],
  );
}

export async function readSales(database: Pool | PoolClient, bakeryId: string, date: string, code: string, saleId?: string) {
  const { rows } = await database.query<RecordedSale>(
    `SELECT s.id, s.units, s.recorded_at AS "recordedAt",
            COALESCE(r.stockout_at >= s.recorded_at, false) AS "precedesStockout",
            jsonb_agg(jsonb_build_object('lotId', source.lot_id, 'units', source.units) ORDER BY source.lot_id) AS portions
     FROM sale_entries s JOIN sale_lot_sources source
       ON (source.bakery_id, source.business_date, source.sale_id) = (s.bakery_id, s.business_date, s.id)
     JOIN daily_product_results r
       ON (r.bakery_id, r.business_date, r.product_code) = (s.bakery_id, s.business_date, s.product_code)
     WHERE s.bakery_id = $1 AND s.business_date = $2 AND s.product_code = $3
       AND ($4::uuid IS NULL OR s.id = $4)
     GROUP BY s.id, s.units, s.recorded_at, r.stockout_at ORDER BY s.recorded_at DESC, s.id`,
    [bakeryId, date, code, saleId ?? null],
  );
  return rows;
}

export async function readSaleSources(pool: Pool, bakeryId: string, date: string, code: string): Promise<SaleSources> {
  const [lots, sales] = await Promise.all([readBreadLots(pool, bakeryId, date, code), readSales(pool, bakeryId, date, code)]);
  return { lots, sales };
}

export function changeSaleSources(pool: Pool, bakeryId: string, date: string, code: string, id: string, portions: LotPortion[]) {
  return withLockedDay(pool, bakeryId, date, async (client, closed) => {
    if (closed) return dayError(409, "Hari sudah ditutup.");
    const [sale] = await readSales(client, bakeryId, date, code, id);
    if (!sale) return dayError(404, "Penjualan dengan rincian asal stok tidak ditemukan.");
    const lots = restorePortions(await readBreadLots(client, bakeryId, date, code), sale.portions);
    if (!validPortions(lots, portions, sale.units)) return dayError(409, "Asal roti melampaui stok atau jumlah penjualan berubah.");
    await saveSalePortions(client, bakeryId, date, id, code, portions, sale.portions);
    return { status: 200 };
  });
}

export async function settleBreadLots(client: PoolClient, bakeryId: string, date: string, code: string, allocation: Allocation, lots: BreadLot[]) {
  await ensureLegacyLot(client, bakeryId, date, code, lots);
  const balance = lots.map((lot) => ({ ...lot }));
  const outcomes = new Map<string, Allocation>();
  for (const action of ["discarded", "redirected", "processed", "stored"] as const) {
    for (const portion of takeFifo(balance, allocation[action])) {
      const lot = balance.find(({ id }) => id === portion.lotId);
      if (!lot) continue;
      lot.availableUnits -= portion.units;
      const counts = outcomes.get(lot.id) ?? emptyAllocation();
      counts[action] += portion.units;
      outcomes.set(lot.id, counts);
    }
  }
  for (const [id, counts] of outcomes) {
    await client.query(
      `UPDATE bread_lots SET available_units = 0, stored_units = $5, processed_units = $6, redirected_units = $7, discarded_units = $8
       WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3 AND id = $4`,
      [bakeryId, date, code, id, counts.stored, counts.processed, counts.redirected, counts.discarded],
    );
  }
}
