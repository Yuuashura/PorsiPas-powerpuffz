import type { Pool, PoolClient } from "pg";
import { openableDays, unfitUnits, type DayProduct, type MorningCount, type OperationDay } from "../../shared/operations";
import { fifoCostIdr, removePortions, takeFifo, validPortions } from "../../shared/bread-stock";
import { photoUrl } from "../catalog";
import { ensureLegacyLot, readBreadLots, readMorningLots, readSales, saveSalePortions, storeMorningLots } from "./bread-stock";
import { dayBefore, dayClosed, dayError, requestedDay, withLockedDay, withOpenDay, type ProductDay } from "./day-transaction";

/** A product without a row for the day before has an opening stock that staff typed in, not bread that was stored. */
export const carriedOver = `EXISTS (SELECT 1 FROM daily_product_results stored
  WHERE (stored.bakery_id, stored.business_date, stored.product_code)
    = (r.bakery_id, ${dayBefore("r.bakery_id", "r.business_date")}, r.product_code))`;

export async function readOperationDay(
  database: Pool | PoolClient, bakeryId: string, businessDate?: string,
): Promise<OperationDay | null> {
  const { rows } = await database.query<{ businessDate: string; closed: boolean; product: DayProduct }>(
    `SELECT r.business_date::text AS "businessDate", d.closed_at IS NOT NULL AS closed,
            jsonb_build_object(
              'code', p.code, 'name', p.name, 'kind', p.kind, 'variety', p.variety, 'photoIndex', p.photo_index,
              'unitsPerTray', COALESCE(plan.units_per_tray, p.units_per_tray), 'photoUrl', ${photoUrl},
              'openingUnits', r.opening_units, 'morningUnits', r.morning_units, 'carriedOver', ${carriedOver},
              'morningConfirmed', r.morning_confirmed_at IS NOT NULL, 'producedUnits', r.produced_units,
              'soldUnits', r.sold_units, 'stockout', r.stockout_at IS NOT NULL, 'unmetUnits', r.unmet_units,
              'planClosed', plan.closed_at IS NOT NULL,
              'availableUnits', CASE WHEN d.closed_at IS NULL AND r.morning_confirmed_at IS NOT NULL
                THEN r.remaining_units ELSE 0 END
            ) AS product
     FROM daily_product_results r
     JOIN production_days d USING (bakery_id, business_date)
     JOIN products p ON (p.bakery_id, p.code) = (r.bakery_id, r.product_code)
     LEFT JOIN production_plan plan ON (plan.bakery_id, plan.business_date, plan.product_code)
       = (r.bakery_id, r.business_date, r.product_code)
     WHERE r.bakery_id = $1 AND r.business_date = ${requestedDay}
     ORDER BY p.photo_index, p.code`,
    [bakeryId, businessDate ?? null],
  );
  if (!rows.length) return null;
  const { businessDate: date, closed } = rows[0];
  return { businessDate: date, closed, products: rows.map(({ product }) => product) };
}

const saved = { status: 200 };

/** The oldest bread is the first to be unfit, the same order that closing uses for discarded bread. */
async function confirmMorningProduct(client: PoolClient, productDay: ProductDay, product: DayProduct, fitUnits: number) {
  const { bakeryId, date, code } = productDay;
  const { openingUnits } = product;
  const lots = await readMorningLots(client, productDay, openingUnits);
  await client.query(
    `UPDATE daily_product_results SET morning_units = $4, morning_waste_cost_idr = $5, morning_confirmed_at = now()
     WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3`,
    [bakeryId, date, code, fitUnits, fifoCostIdr(lots, unfitUnits(product, fitUnits))],
  );
  await storeMorningLots(client, productDay, removePortions(lots, takeFifo(lots, openingUnits - fitUnits)));
}

export function confirmMorning(pool: Pool, bakeryId: string, date: string, counts: MorningCount[]) {
  return withOpenDay(pool, bakeryId, date, async (client) => {
    const day = await readOperationDay(client, bakeryId, date);
    const unitsByCode = new Map(counts.map(({ productCode, units }) => [productCode, units]));
    if (!day || unitsByCode.size !== counts.length || day.products.length !== counts.length
      || day.products.some(({ code }) => !unitsByCode.has(code))) {
      return dayError(409, "Daftar produk berubah. Muat ulang halaman, lalu periksa setiap produk.");
    }

    const changed = day.products.find(({ code, morningConfirmed, morningUnits }) =>
      morningConfirmed && unitsByCode.get(code) !== morningUnits);
    if (changed) return dayError(409, `Stok pagi ${changed.name} sudah dikonfirmasi. Muat ulang data.`);
    const tooMany = day.products.find(({ code, openingUnits }) => (unitsByCode.get(code) ?? 0) > openingUnits);
    if (tooMany) return dayError(400, `Jumlah layak jual ${tooMany.name} melebihi stok yang disimpan.`);

    for (const product of day.products.filter(({ morningConfirmed }) => !morningConfirmed)) {
      await confirmMorningProduct(client, { bakeryId, date, code: product.code }, product, unitsByCode.get(product.code) ?? 0);
    }
    return saved;
  });
}

async function readSalesProduct(client: PoolClient, { bakeryId, date, code }: ProductDay, action: "penjualan" | "stok habis") {
  const day = await readOperationDay(client, bakeryId, date);
  const product = day?.products.find((item) => item.code === code);
  if (!product) return dayError(404, "Produk tidak ditemukan pada hari ini.");
  if (!product.morningConfirmed) return dayError(409, `Konfirmasi stok pagi sebelum mencatat ${action}.`);
  return product;
}

type Sale = { id: string; productCode: string; units: number };

async function findSale(client: PoolClient, bakeryId: string, date: string, id: string) {
  const { rows } = await client.query<{ productCode: string; units: number; cancelled: boolean }>(
    `SELECT product_code AS "productCode", units, cancelled_at IS NOT NULL AS cancelled FROM sale_entries
     WHERE bakery_id = $1 AND business_date = $2 AND id = $3`,
    [bakeryId, date, id],
  );
  return rows[0];
}

function answerRepeatedSale(previous: Awaited<ReturnType<typeof findSale>>, { productCode, units }: Sale) {
  if (previous.cancelled) return dayError(409, "Penjualan ini sudah dihapus. Muat ulang halaman sebelum mencatat lagi.");
  return previous.productCode === productCode && previous.units === units
    ? saved : dayError(409, "Pengiriman sebelumnya memakai jumlah atau produk berbeda. Periksa penjualan tercatat.");
}

export function recordSale(pool: Pool, bakeryId: string, date: string, sale: Sale) {
  return withLockedDay(pool, bakeryId, date, async (client, closed) => {
    const { id, productCode, units } = sale;
    const productDay = { bakeryId, date, code: productCode };
    const previous = await findSale(client, bakeryId, date, id);
    if (previous) return answerRepeatedSale(previous, sale);
    if (closed) return dayClosed();
    const product = await readSalesProduct(client, productDay, "penjualan");
    if ("status" in product) return product;
    if (units > product.availableUnits) return dayError(409, `Stok siap jual tersisa ${product.availableUnits} roti.`);
    const lots = await readBreadLots(client, bakeryId, date, productCode);
    const portions = takeFifo(lots, units);
    if (!validPortions(lots, portions, units)) return dayError(409, "Asal stok tidak cukup atau jumlahnya tidak sesuai penjualan.");
    await ensureLegacyLot(client, productDay, lots);

    await client.query(
      `INSERT INTO sale_entries (bakery_id, business_date, id, product_code, units, recorded_at)
       VALUES ($1, $2, $3, $4, $5, clock_timestamp())`,
      [bakeryId, date, id, productCode, units],
    );
    await saveSalePortions(client, productDay, id, { portions });
    // Selling out again makes the missing demand unknown again. An answer about the first time says nothing about this one.
    await client.query(
      `UPDATE daily_product_results
       SET sold_units = sold_units + $4,
           stockout_at = CASE WHEN $5 THEN COALESCE(stockout_at, clock_timestamp()) ELSE stockout_at END,
           unmet_units = CASE WHEN $5 THEN NULL ELSE unmet_units END
       WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3`,
      [bakeryId, date, productCode, units, units === product.availableUnits],
    );
    return saved;
  });
}

/**
 * Gives the bread back to its lots. While that bread was wrongly counted as sold, a stock-out could not be real,
 * so one noted after the sale is removed. A stock-out noted before it stays.
 */
export function cancelSale(pool: Pool, bakeryId: string, date: string, id: string) {
  return withLockedDay(pool, bakeryId, date, async (client, closed) => {
    const sale = await findSale(client, bakeryId, date, id);
    if (sale?.cancelled) return { ...saved, stockoutCleared: false };
    if (closed) return dayClosed();
    const [recorded] = sale ? await readSales(client, { bakeryId, date, code: sale.productCode }, id) : [];
    if (!recorded) return dayError(404, "Penjualan dengan rincian asal stok tidak ditemukan.");

    const { units, portions, precedesStockout } = recorded;
    await saveSalePortions(client, { bakeryId, date, code: sale.productCode }, id, { portions: [], previous: portions });
    await client.query(
      "UPDATE sale_entries SET cancelled_at = now() WHERE bakery_id = $1 AND business_date = $2 AND id = $3",
      [bakeryId, date, id],
    );
    await client.query(
      `UPDATE daily_product_results
       SET sold_units = sold_units - $4,
           stockout_at = CASE WHEN $5 THEN NULL ELSE stockout_at END,
           unmet_units = CASE WHEN $5 THEN NULL ELSE unmet_units END
       WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3`,
      [bakeryId, date, sale.productCode, units, precedesStockout],
    );
    return { ...saved, stockoutCleared: precedesStockout };
  });
}

export function recordStockout(pool: Pool, productDay: ProductDay, unmetUnits: number | null) {
  const { bakeryId, date, code } = productDay;
  return withOpenDay(pool, bakeryId, date, async (client) => {
    const product = await readSalesProduct(client, productDay, "stok habis");
    if ("status" in product) return product;
    if (product.availableUnits > 0 && !product.stockout) return dayError(409, "Produk masih punya stok siap jual.");

    await client.query(
      `UPDATE daily_product_results SET stockout_at = COALESCE(stockout_at, clock_timestamp()), unmet_units = $4
       WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3`,
      [bakeryId, date, code, unmetUnits],
    );
    return saved;
  });
}

/** The days that can follow a closed one, seen from the time zone of the bakery. */
export async function readNextDays(database: Pool | PoolClient, bakeryId: string, closedDate: string) {
  const { rows: [{ today }] } = await database.query<{ today: string }>(
    "SELECT (now() AT TIME ZONE timezone)::date::text AS today FROM bakeries WHERE id = $1", [bakeryId],
  );
  return openableDays(closedDate, today);
}

export function startNextDay(pool: Pool, bakeryId: string, date: string, nextDate: string) {
  return withLockedDay(pool, bakeryId, date, async (client, closed) => {
    if (!closed) return dayError(409, "Tutup hari ini sebelum memulai hari berikutnya.");
    const { rows: [{ opened }] } = await client.query<{ opened: string | null }>(
      "SELECT min(business_date)::text AS opened FROM production_days WHERE bakery_id = $1 AND business_date > $2", [bakeryId, date],
    );
    if (opened) return opened === nextDate ? saved : dayError(409, "Hari lain sudah dibuka. Muat ulang halaman.");
    if (!(await readNextDays(client, bakeryId, date)).includes(nextDate)) {
      return dayError(400, "Pilih hari sesudah hari yang ditutup, atau hari ini.");
    }
    await client.query("INSERT INTO production_days (bakery_id, business_date) VALUES ($1, $2)", [bakeryId, nextDate]);
    await client.query(
      `INSERT INTO daily_product_results (
         bakery_id, business_date, product_code, opening_units, morning_units, produced_units, sold_units, unit_cost_idr
       )
       SELECT p.bakery_id, $3::date, p.code, COALESCE(previous.stored_units, 0), 0, 0, 0, previous.unit_cost_idr
       FROM products p LEFT JOIN daily_product_results previous
         ON (previous.bakery_id, previous.product_code, previous.business_date) = (p.bakery_id, p.code, $2::date)
       WHERE p.bakery_id = $1 AND p.kind <> 'Olahan'`,
      [bakeryId, date, nextDate],
    );
    return saved;
  });
}
