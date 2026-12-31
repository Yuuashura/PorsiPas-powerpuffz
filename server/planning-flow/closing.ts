import type { Pool, PoolClient } from "pg";
import {
  closingActions, estimateWasteCostIdr, evaluateClosingItem, isClosingAllocation, processingTargetCode, totalAllocations,
  type ClosingData, type ClosingItem, type ClosingRow, type ClosingSelection,
} from "../../shared/closing";
import { unfitUnits, type DayProduct } from "../../shared/operations";
import { photoUrl } from "../catalog";
import { dayError, requestedDay, withLockedDay } from "./day-transaction";
import { readBreadLots, settleBreadLots } from "./bread-stock";
import { queueProcessedBatches, readProcessedProducts } from "./processed-stock";
import { carriedOver } from "./operations";

export function parseClosingSelections(value: unknown): ClosingSelection[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;

  const selections: ClosingSelection[] = [];
  const productCodes = new Set<string>();
  for (const item of value) {
    const { productCode: code, allocation, targetCode: submittedTarget }: Partial<ClosingSelection> = item ?? {};
    if (typeof code !== "string" || !code || productCodes.has(code) || !isClosingAllocation(allocation)) return null;
    const targetCode = processingTargetCode(allocation.processed, submittedTarget);
    if (targetCode === undefined) return null;
    selections.push({ productCode: code, allocation, targetCode });
    productCodes.add(code);
  }
  return selections;
}

type StoredItem = Omit<ClosingItem, "morningWasteUnits"> & Pick<DayProduct, "openingUnits" | "carriedOver">;

function withMorningWaste({ openingUnits, carriedOver: stored, ...item }: StoredItem): ClosingItem {
  const morningWasteUnits = item.morningConfirmed ? unfitUnits({ openingUnits, carriedOver: stored }, item.morningUnits) : 0;
  return { ...item, morningWasteUnits, morningWasteCostIdr: morningWasteUnits ? item.morningWasteCostIdr : 0 };
}

export async function readClosing(
  database: Pool | PoolClient,
  bakeryId: string,
  businessDate?: string,
): Promise<ClosingData | null> {
  const { rows } = await database.query<{ businessDate: string; closed: boolean; wasteCostIdr: number | null; item: StoredItem }>(
    `SELECT r.business_date::text AS "businessDate", d.closed_at IS NOT NULL AS closed,
            d.waste_cost_idr::float8 AS "wasteCostIdr",
            jsonb_build_object(
              'product', jsonb_build_object('code', p.code, 'name', p.name, 'kind', p.kind,
                'variety', p.variety, 'photoIndex', p.photo_index, 'photoUrl', ${photoUrl}),
              'morningUnits', r.morning_units, 'producedUnits', r.produced_units, 'soldUnits', r.sold_units,
              'morningConfirmed', r.morning_confirmed_at IS NOT NULL,
              'demandUnknown', r.stockout_at IS NOT NULL AND r.unmet_units IS NULL,
              'openingUnits', r.opening_units, 'carriedOver', ${carriedOver}, 'morningWasteCostIdr', r.morning_waste_cost_idr,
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
     WHERE r.bakery_id = $1 AND r.business_date = ${requestedDay}
     ORDER BY p.photo_index, p.code`,
    [bakeryId, businessDate ?? null],
  );
  if (!rows.length) return null;
  const { closed, businessDate: date, wasteCostIdr } = rows[0];
  const lots = closed ? undefined : await readBreadLots(database, bakeryId, date);
  const items = rows.map(({ item }) => ({ ...withMorningWaste(item), lots: lots?.filter(({ productCode }) => productCode === item.product.code) }));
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

function matchClosingItems(day: ClosingData, selections: ClosingSelection[]) {
  if (day.items.length !== selections.length) return null;
  const byCode = new Map(selections.map((choice) => [choice.productCode, choice]));
  const rows = [];
  for (const item of day.items) {
    const choice = byCode.get(item.product.code);
    if (!choice) return null;
    rows.push(evaluateClosingItem(item, choice, day.targets));
  }
  return rows;
}

function validateOpenClosing(rows: ClosingRow[]) {
  if (rows.some((row) => !row.morningConfirmed)) {
    return dayError(409, "Konfirmasi stok pagi sebelum menutup hari.");
  }
  const invalid = rows.find(({ unallocatedUnits }) => unallocatedUnits !== 0);
  if (invalid) return dayError(400, `Pemilahan ${invalid.product.name} harus berjumlah ${invalid.remainingUnits} roti.`);
  if (rows.some(({ needsTarget }) => needsTarget)) {
    return dayError(400, "Pilih produk tujuan dari katalog olahan bakery ini.");
  }
  if (rows.some(({ lots, remainingUnits }) => lots?.reduce((sum, lot) => sum + lot.availableUnits, 0) !== remainingUnits)) {
    return dayError(409, "Jumlah asal stok tidak sesuai stok harian. Muat ulang sebelum tutup hari.");
  }
}

async function recordClosing(
  client: PoolClient, bakeryId: string, businessDate: string, selections: ClosingSelection[],
) {
  const day = await readClosing(client, bakeryId, businessDate);
  if (!day) return dayError(404, "Belum ada data operasional untuk tanggal ini.");

  const rows = matchClosingItems(day, selections);
  if (!rows) return dayError(400, "Daftar produk berubah. Muat ulang sebelum menyimpan.");
  const units = totalAllocations(rows);
  const result = { status: 200, processedUnits: units.processed };
  if (day.closed) {
    const unchanged = day.items.every(({ allocation, targetCode }, index) =>
      closingActions.every(({ key }) => allocation?.[key] === rows[index].allocation[key])
      && targetCode === rows[index].targetCode);
    return unchanged ? result : dayError(409, "Hari sudah ditutup. Muat ulang untuk melihat pemilahan tersimpan.");
  }

  const error = validateOpenClosing(rows);
  if (error) return error;

  const wasteCostIdr = estimateWasteCostIdr(rows);
  for (const { product, lots, allocation } of rows) {
    const productCode = product.code;
    const { stored, processed, redirected, discarded } = allocation;
    await settleBreadLots(client, { bakeryId, date: businessDate, code: productCode }, allocation, lots ?? []);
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
    "UPDATE production_days SET closed_at = now(), waste_cost_idr = $3 WHERE bakery_id = $1 AND business_date = $2",
    [bakeryId, businessDate, wasteCostIdr],
  );
  return result;
}

export async function saveClosing(
  pool: Pool, bakeryId: string, businessDate: string, selections: ClosingSelection[],
) {
  return withLockedDay(pool, bakeryId, businessDate, (client) =>
    recordClosing(client, bakeryId, businessDate, selections));
}
