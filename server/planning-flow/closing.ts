import type { Pool, PoolClient } from "pg";
import {
  allocatedUnits, closingActions, summarizeClosing,
  type Allocation, type ClosingData, type ClosingItem, type ClosingSelection,
} from "../../shared/closing";
import { dayError, withLockedDay } from "./day-transaction";
import { readBreadLots, settleBreadLots } from "./bread-stock";
import { queueProcessedBatches, readProcessedProducts } from "./olahan";
import { catalogCode } from "../../shared/catalog";
import { isRecordedUnitCount } from "../../shared/shifts";

export function parseClosingSelections(value: unknown): ClosingSelection[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;

  const selections: ClosingSelection[] = [];
  const productCodes = new Set<string>();
  for (const item of value) {
    const code: unknown = item?.productCode;
    const allocation: unknown = item?.allocation;
    const targetCode: unknown = item?.targetCode;
    if (typeof code !== "string" || !code || productCodes.has(code)
      || typeof allocation !== "object" || allocation === null) return null;
    if (!closingActions.every(({ key }) => {
      const units: unknown = Reflect.get(allocation, key);
      return isRecordedUnitCount(units);
    })) return null;
    const parsedAllocation = allocation as Allocation;
    const target = typeof targetCode === "string" && catalogCode.test(targetCode) ? targetCode : null;
    if (parsedAllocation.processed > 0 && target === null) return null;
    selections.push({ productCode: code, allocation: parsedAllocation, targetCode: parsedAllocation.processed > 0 ? target : null });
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
              'targetCode', (SELECT batch.product_code FROM drying_batches batch JOIN drying_inputs input
                ON (input.bakery_id, input.batch_id) = (batch.bakery_id, batch.id)
                WHERE batch.bakery_id = r.bakery_id AND batch.business_date = r.business_date
                  AND batch.output_unit IS NOT NULL AND input.product_code = r.product_code LIMIT 1)
            ) AS item
     FROM daily_product_results r
     JOIN production_days d USING (bakery_id, business_date)
     JOIN products p ON (p.bakery_id, p.code) = (r.bakery_id, r.product_code)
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
  const targets = await readProcessedProducts(database, bakeryId);
  const { rows: materialUsage } = await database.query<ClosingData["materialUsage"][number]>(
    `SELECT material.code, max(material.name) AS name, sum(material.grams)::float8 AS grams
     FROM production_stages stage
     CROSS JOIN LATERAL jsonb_to_recordset(stage.material_usage) AS material(code text, name text, grams integer)
     WHERE stage.bakery_id = $1 AND stage.business_date = $2
     GROUP BY material.code ORDER BY name, material.code`, [bakeryId, date],
  );
  return { businessDate: date, closed, wasteCostIdr, items, targets, materialUsage };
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
    const unchanged = day.items.every(({ product, allocation, targetCode }) =>
      closingActions.every(({ key }) => allocation?.[key] === allocations[product.code][key])
      && (targetCode ?? null)
         === (selections.find((selection) => selection.productCode === product.code)?.targetCode ?? null));
    return unchanged ? result : { status: 409, message: "Hari sudah ditutup. Muat ulang untuk melihat pemilahan tersimpan." };
  }
  if (day.items.some((item) => !item.morningConfirmed)) {
    return dayError(409, "Konfirmasi stok pagi sebelum menutup hari.");
  }

  const invalid = day.items.find(({ product, remainingUnits }) => allocatedUnits(allocations[product.code]) !== remainingUnits);
  if (invalid) return { status: 400, message: `Pemilahan ${invalid.product.name} harus berjumlah ${invalid.remainingUnits} roti.` };
  if (selections.some(({ targetCode }) => targetCode !== null && !day.targets.some(({ code }) => code === targetCode))) {
    return dayError(400, "Pilih produk tujuan dari katalog olahan bakery ini.");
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
  await queueProcessedBatches(client, bakeryId, businessDate, selections);
  await client.query(
    "UPDATE production_plan SET closed_at = now() WHERE bakery_id = $1 AND business_date = $2 AND closed_at IS NULL",
    [bakeryId, businessDate],
  );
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
