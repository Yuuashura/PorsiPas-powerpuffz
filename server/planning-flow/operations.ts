import type { Pool, PoolClient } from "pg";
import type { DayProduct, MorningCount, OperationDay } from "../../shared/operations";
import { takeFifo, validPortions, type LotPortion } from "../../shared/bread-stock";
import { carryMorningLots, ensureLegacyLot, readBreadLots, saveSalePortions } from "./bread-stock";
import { dayError, withLockedDay } from "./day-transaction";

export async function readOperationDay(
  database: Pool | PoolClient, bakeryId: string, businessDate?: string,
): Promise<OperationDay | null> {
  const { rows } = await database.query<{ businessDate: string; closed: boolean; product: DayProduct }>(
    `SELECT r.business_date::text AS "businessDate", d.closed_at IS NOT NULL AS closed,
            jsonb_build_object(
              'code', p.code, 'name', p.name, 'kind', p.kind, 'variety', p.variety, 'photoIndex', p.photo_index,
              'unitsPerTray', COALESCE(plan.units_per_tray, p.units_per_tray), 'photoData', p.photo_data,
              'openingUnits', r.opening_units, 'morningUnits', r.morning_units,
              'morningConfirmed', r.morning_confirmed_at IS NOT NULL, 'producedUnits', r.produced_units,
              'soldUnits', r.sold_units, 'stockout', r.stockout_at IS NOT NULL, 'unmetUnits', r.unmet_units,
              'availableUnits', CASE WHEN d.closed_at IS NULL AND r.morning_confirmed_at IS NOT NULL
                THEN r.remaining_units ELSE 0 END
            ) AS product
     FROM daily_product_results r
     JOIN production_days d USING (bakery_id, business_date)
     JOIN products p ON (p.bakery_id, p.code) = (r.bakery_id, r.product_code)
     LEFT JOIN production_plan plan ON (plan.bakery_id, plan.business_date, plan.product_code)
       = (r.bakery_id, r.business_date, r.product_code)
     WHERE r.bakery_id = $1 AND r.business_date = COALESCE(
       $2::date, (SELECT max(business_date) FROM production_days WHERE bakery_id = $1)
     )
     ORDER BY p.photo_index, p.code`,
    [bakeryId, businessDate ?? null],
  );
  if (!rows.length) return null;
  const { businessDate: date, closed } = rows[0];
  return { businessDate: date, closed, products: rows.map(({ product }) => product) };
}

const saved = { status: 200 };
const dayClosed = () => dayError(409, "Hari sudah ditutup.");

export function confirmMorning(pool: Pool, bakeryId: string, date: string, counts: MorningCount[]) {
  return withLockedDay(pool, bakeryId, date, async (client, closed) => {
    if (closed) return dayClosed();
    const day = await readOperationDay(client, bakeryId, date);
    const unitsByCode = new Map(counts.map(({ productCode, units }) => [productCode, units]));
    if (!day || unitsByCode.size !== counts.length || day.products.length !== counts.length
      || day.products.some(({ code }) => !unitsByCode.has(code))) {
      return dayError(400, "Isi jumlah layak jual untuk setiap produk.");
    }

    const changed = day.products.find(({ code, morningConfirmed, morningUnits }) =>
      morningConfirmed && unitsByCode.get(code) !== morningUnits);
    if (changed) return dayError(409, `Stok pagi ${changed.name} sudah dikonfirmasi. Muat ulang data.`);
    const tooMany = day.products.find(({ code, openingUnits }) => (unitsByCode.get(code) ?? 0) > openingUnits);
    if (tooMany) return dayError(400, `Jumlah layak jual ${tooMany.name} melebihi stok yang disimpan.`);

    for (const { productCode, units } of counts) {
      const recorded = await client.query(
        `UPDATE daily_product_results SET morning_units = $4, morning_confirmed_at = now()
         WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3 AND morning_confirmed_at IS NULL`,
        [bakeryId, date, productCode, units],
      );
      if (recorded.rowCount) await carryMorningLots(client, bakeryId, date, productCode, units);
    }
    return saved;
  });
}

async function readSalesProduct(
  client: PoolClient, bakeryId: string, date: string, productCode: string, action: "penjualan" | "stok habis",
) {
  const day = await readOperationDay(client, bakeryId, date);
  const product = day?.products.find(({ code }) => code === productCode);
  if (!product) return dayError(404, "Produk tidak ditemukan pada hari ini.");
  if (!product.morningConfirmed) return dayError(409, `Konfirmasi stok pagi sebelum mencatat ${action}.`);
  return product;
}

type Sale = { id: string; productCode: string; units: number; portions?: LotPortion[] };

export function recordSale(pool: Pool, bakeryId: string, date: string, sale: Sale) {
  return withLockedDay(pool, bakeryId, date, async (client, closed) => {
    const { id, productCode, units } = sale;
    const { rows } = await client.query<{ productCode: string; units: number }>(
      `SELECT product_code AS "productCode", units FROM sale_entries
       WHERE bakery_id = $1 AND business_date = $2 AND id = $3`,
      [bakeryId, date, id],
    );
    const previous = rows[0];
    if (previous) {
      return previous.productCode === productCode && previous.units === units
        ? saved : dayError(409, "Pengiriman sebelumnya memakai jumlah atau produk berbeda. Periksa penjualan tercatat.");
    }
    if (closed) return dayClosed();
    const product = await readSalesProduct(client, bakeryId, date, productCode, "penjualan");
    if ("status" in product) return product;
    if (units > product.availableUnits) return dayError(409, `Stok siap jual tersisa ${product.availableUnits} roti.`);
    const lots = await readBreadLots(client, bakeryId, date, productCode);
    const portions = sale.portions ?? takeFifo(lots, units);
    if (!validPortions(lots, portions, units)) return dayError(409, "Asal stok tidak cukup atau jumlahnya tidak sesuai penjualan.");
    await ensureLegacyLot(client, bakeryId, date, productCode, lots);

    await client.query(
      `INSERT INTO sale_entries (bakery_id, business_date, id, product_code, units)
       VALUES ($1, $2, $3, $4, $5)`,
      [bakeryId, date, id, productCode, units],
    );
    await saveSalePortions(client, bakeryId, date, id, productCode, portions);
    await client.query(
      `UPDATE daily_product_results
       SET sold_units = sold_units + $4,
           stockout_at = CASE WHEN $5 THEN COALESCE(stockout_at, now()) ELSE stockout_at END
       WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3`,
      [bakeryId, date, productCode, units, units === product.availableUnits],
    );
    return saved;
  });
}

export function recordStockout(pool: Pool, bakeryId: string, date: string, productCode: string, unmetUnits: number | null) {
  return withLockedDay(pool, bakeryId, date, async (client, closed) => {
    if (closed) return dayClosed();
    const product = await readSalesProduct(client, bakeryId, date, productCode, "stok habis");
    if ("status" in product) return product;
    if (product.availableUnits > 0 && !product.stockout) return dayError(409, "Produk masih punya stok siap jual.");

    await client.query(
      `UPDATE daily_product_results SET stockout_at = COALESCE(stockout_at, now()), unmet_units = $4
       WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3`,
      [bakeryId, date, productCode, unmetUnits],
    );
    return saved;
  });
}

export function startNextDay(pool: Pool, bakeryId: string, date: string) {
  return withLockedDay(pool, bakeryId, date, async (client, closed) => {
    if (!closed) return dayError(409, "Tutup hari ini sebelum memulai hari berikutnya.");
    const { rowCount } = await client.query(
      `INSERT INTO production_days (bakery_id, business_date)
       SELECT $1, $2::date + 1
       WHERE NOT EXISTS (SELECT 1 FROM production_days WHERE bakery_id = $1 AND business_date > $2::date)
       ON CONFLICT (bakery_id, business_date) DO NOTHING`,
      [bakeryId, date],
    );
    if (rowCount) {
      await client.query(
        `INSERT INTO daily_product_results (
           bakery_id, business_date, product_code, opening_units, morning_units, produced_units, sold_units, unit_cost_idr
         )
         SELECT p.bakery_id, $2::date + 1, p.code, COALESCE(previous.stored_units, 0), 0, 0, 0, previous.unit_cost_idr
         FROM products p LEFT JOIN daily_product_results previous
           ON (previous.bakery_id, previous.product_code, previous.business_date) = (p.bakery_id, p.code, $2::date)
         WHERE p.bakery_id = $1 AND p.kind <> 'Olahan'`,
        [bakeryId, date],
      );
    }
    return saved;
  });
}
