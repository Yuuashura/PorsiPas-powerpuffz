import type { Pool, PoolClient } from "pg";
import {
  allocatedUnits, closingActions, summarizeClosing,
  type Allocation, type ClosingData, type ClosingItem, type ClosingSelection,
} from "../shared/closing";
import { dayError, withLockedDay } from "./day-transaction";
import { readBreadLots, settleBreadLots } from "./bread-stock";

export function parseClosingSelections(value: unknown): ClosingSelection[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;

  const selections: ClosingSelection[] = [];
  const productCodes = new Set<string>();
  for (const item of value) {
    const code: unknown = item?.productCode;
    const allocation: unknown = item?.allocation;
    if (typeof code !== "string" || !code || productCodes.has(code)
      || typeof allocation !== "object" || allocation === null) return null;
    if (!closingActions.every(({ key }) => {
      const units: unknown = Reflect.get(allocation, key);
      return typeof units === "number" && Number.isSafeInteger(units) && units >= 0;
    })) return null;
    selections.push({ productCode: code, allocation: allocation as Allocation });
    productCodes.add(code);
  }
  return selections;
}

export async function readClosing(
  database: Pool | PoolClient,
  bakeryId: string,
  businessDate?: string,
): Promise<ClosingData | null> {
  const { rows } = await database.query<{ businessDate: string; closed: boolean; wasteCostIdr: number | null; item: ClosingItem }>(
    `SELECT r.business_date::text AS "businessDate", d.closed_at IS NOT NULL AS closed,
            d.waste_cost_idr AS "wasteCostIdr",
            jsonb_build_object(
              'product', jsonb_build_object('code', p.code, 'name', p.name, 'kind', p.kind,
                'variety', p.variety, 'photoIndex', p.photo_index, 'photoData', p.photo_data),
              'morningUnits', r.morning_units, 'producedUnits', r.produced_units, 'soldUnits', r.sold_units,
              'morningConfirmed', r.morning_confirmed_at IS NOT NULL,
              'remainingUnits', r.remaining_units,
              'unitCostIdr', r.unit_cost_idr,
              'allocation', CASE WHEN r.stored_units IS NOT NULL THEN jsonb_build_object(
                'stored', r.stored_units, 'processed', r.processed_units,
                'redirected', r.redirected_units, 'discarded', r.discarded_units
              ) END,
              'confirmedProcessingUnits', CASE WHEN b.confirmed_at IS NOT NULL THEN COALESCE(i.input_units, 0) END
            ) AS item
     FROM daily_product_results r
     JOIN production_days d USING (bakery_id, business_date)
     JOIN products p ON (p.bakery_id, p.code) = (r.bakery_id, r.product_code)
     LEFT JOIN drying_batches b ON (b.bakery_id, b.id) = (r.bakery_id, 'olah-' || r.business_date)
     LEFT JOIN drying_inputs i ON (i.bakery_id, i.batch_id, i.product_code) = (b.bakery_id, b.id, r.product_code)
     WHERE r.bakery_id = $1 AND r.business_date = COALESCE(
       $2::date, (SELECT max(business_date) FROM production_days WHERE bakery_id = $1)
     )
     ORDER BY p.photo_index, p.code`,
    [bakeryId, businessDate ?? null],
  );
  if (!rows.length) return null;
  const { closed, businessDate: date, wasteCostIdr } = rows[0];
  const lots = closed ? undefined : await readBreadLots(database, bakeryId, date);
  const items = rows.map(({ item }) => ({ ...item, lots: lots?.filter(({ productCode }) => productCode === item.product.code) }));
  return { businessDate: date, closed, wasteCostIdr, items };
}

async function prepareDrying(
  client: PoolClient, bakeryId: string, businessDate: string, processedUnits: number,
) {
  const batchId = `olah-${businessDate}`;
  const batch = [bakeryId, batchId];
  // The original demo could have an unconfirmed batch before closing was implemented.
  await client.query(
    `DELETE FROM drying_inputs i USING drying_batches b
     WHERE (i.bakery_id, i.batch_id) = (b.bakery_id, b.id)
       AND b.bakery_id = $1 AND b.id = $2 AND b.confirmed_at IS NULL`,
    batch,
  );
  if (processedUnits === 0) return;

  await client.query(
    `INSERT INTO drying_batches (bakery_id, id, business_date, product_code)
     VALUES ($1, $2, $3, 'OLH-KRG') ON CONFLICT (bakery_id, id) DO NOTHING`,
    [...batch, businessDate],
  );
  await client.query(
    `INSERT INTO drying_inputs (bakery_id, batch_id, product_code, input_units)
     SELECT bakery_id, $2, product_code, processed_units
     FROM daily_product_results WHERE bakery_id = $1 AND business_date = $3 AND processed_units > 0`,
    [...batch, businessDate],
  );
}

async function recordClosing(
  client: PoolClient, bakeryId: string, businessDate: string, selections: ClosingSelection[],
) {
  const day = await readClosing(client, bakeryId, businessDate);
  if (!day) return { status: 404, message: "Belum ada data operasional untuk tanggal ini." };

  const allocations = Object.fromEntries(selections.map(({ productCode, allocation }) => [productCode, allocation]));
  if (day.items.length !== selections.length || day.items.some(({ product }) => !Object.hasOwn(allocations, product.code))) {
    return { status: 400, message: "Daftar produk berubah. Muat ulang sebelum menyimpan." };
  }
  const { units, wasteCostIdr } = summarizeClosing(day.items, allocations);
  const result = { status: 200, processedUnits: units.processed };
  if (day.closed) {
    const unchanged = day.items.every(({ product, allocation }) =>
      closingActions.every(({ key }) => allocation?.[key] === allocations[product.code][key]));
    return unchanged ? result : { status: 409, message: "Hari sudah ditutup. Muat ulang untuk melihat pemilahan tersimpan." };
  }
  if (day.items.some((item) => !item.morningConfirmed)) {
    return dayError(409, "Konfirmasi stok pagi sebelum menutup hari.");
  }

  const invalid = day.items.find(({ product, remainingUnits }) => allocatedUnits(allocations[product.code]) !== remainingUnits);
  if (invalid) return { status: 400, message: `Pemilahan ${invalid.product.name} harus berjumlah ${invalid.remainingUnits} roti.` };
  const confirmed = day.items.filter((item) => item.confirmedProcessingUnits !== null);
  if (confirmed.some(({ product, confirmedProcessingUnits }) => allocations[product.code].processed !== confirmedProcessingUnits)) {
    return { status: 409, message: "Jumlah olah harus sesuai sumber batch yang sudah dikonfirmasi." };
  }

  if (day.items.some(({ lots, remainingUnits }) => lots?.reduce((sum, lot) => sum + lot.availableUnits, 0) !== remainingUnits)) {
    return dayError(409, "Jumlah asal stok tidak sesuai stok harian. Muat ulang sebelum tutup hari.");
  }
  for (const { product, lots } of day.items) {
    const productCode = product.code;
    const allocation = allocations[productCode];
    const { stored, processed, redirected, discarded } = allocation;
    await settleBreadLots(client, bakeryId, businessDate, productCode, allocation, lots ?? []);
    await client.query(
      `UPDATE daily_product_results
       SET stored_units = $4, processed_units = $5, redirected_units = $6, discarded_units = $7
       WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3`,
      [bakeryId, businessDate, productCode, stored, processed, redirected, discarded],
    );
  }
  if (!confirmed.length) await prepareDrying(client, bakeryId, businessDate, units.processed);
  await client.query(
    `UPDATE production_days SET closed_at = now(), discarded_units = $3, waste_cost_idr = $4
     WHERE bakery_id = $1 AND business_date = $2`,
    [bakeryId, businessDate, units.discarded, wasteCostIdr],
  );
  return result;
}

export async function saveClosing(
  pool: Pool, bakeryId: string, businessDate: string, selections: ClosingSelection[],
) {
  return withLockedDay(pool, bakeryId, businessDate, (client) =>
    recordClosing(client, bakeryId, businessDate, selections));
}
