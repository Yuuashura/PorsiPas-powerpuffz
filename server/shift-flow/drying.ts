import type { Pool, PoolClient } from "pg";
import type { DryingBatch, ShiftStock } from "../../shared/shifts";
import type { ShiftKey } from "./shifts";

/** The shift flow turns all leftover bread into this one product. */
const driedBread = "OLH-KRG";

export async function prepareDrying(client: PoolClient, [bakeryId, date, shiftNumber]: ShiftKey, counts: ShiftStock[]) {
  const inputs = counts.filter(({ dryingUnits }) => dryingUnits > 0);
  if (!inputs.length) return;
  const batchId = `shift-${date}-${shiftNumber}`;
  // Not every bakery dries bread, so the product only appears once the first batch needs it.
  await client.query(
    `INSERT INTO products (bakery_id, code, name, kind, variety, stock_unit)
     VALUES ($1, $2, 'Roti Kering', 'Olahan', 'Hasil pengolahan sisa', 'bungkus') ON CONFLICT DO NOTHING`,
    [bakeryId, driedBread],
  );
  await client.query(
    `INSERT INTO drying_batches (bakery_id, id, business_date, product_code, source_shift)
     VALUES ($1, $2, $3, $4, $5)`,
    [bakeryId, batchId, date, driedBread, shiftNumber],
  );
  await client.query(
    `INSERT INTO drying_inputs (bakery_id, batch_id, product_code, input_units)
     SELECT $1, $2, "productCode", "dryingUnits"
     FROM jsonb_to_recordset($3::jsonb) AS i("productCode" text, "dryingUnits" integer)`,
    [bakeryId, batchId, JSON.stringify(inputs)],
  );
}

/** Batches that still wait for a result come first. A date narrows the list. */
export const dryingQuery = `
  SELECT b.id, b.business_date::text AS "businessDate", b.source_shift AS "sourceShift",
         b.output_packages AS "outputPackages", b.output_pieces AS "outputPieces",
         jsonb_agg(jsonb_build_object('productCode', p.code, 'name', p.name, 'units', i.input_units)
                   ORDER BY p.name, p.code) AS inputs
  FROM drying_batches b
    JOIN drying_inputs i ON (i.bakery_id, i.batch_id) = (b.bakery_id, b.id)
    JOIN products p ON (p.bakery_id, p.code) = (i.bakery_id, i.product_code)
  WHERE b.bakery_id = $1 AND ($2::date IS NULL OR b.business_date = $2)
  GROUP BY b.bakery_id, b.id
  ORDER BY (b.source_shift IS NOT NULL AND b.output_packages IS NULL) DESC,
           b.business_date DESC, b.source_shift DESC NULLS LAST, b.id`;

export async function readDrying(pool: Pool, bakeryId: string, date: string) {
  return (await pool.query<DryingBatch>(dryingQuery, [bakeryId, date])).rows;
}

export async function confirmDrying(pool: Pool, bakeryId: string, id: string, packages: number) {
  const saved = await pool.query(
    `UPDATE drying_batches SET output_packages = $3, packaged_at = now()
     WHERE bakery_id = $1 AND id = $2 AND source_shift IS NOT NULL AND output_packages IS NULL
       AND EXISTS (SELECT 1 FROM drying_inputs WHERE bakery_id = $1 AND batch_id = $2)`,
    [bakeryId, id, packages],
  );
  if (saved.rowCount) return { status: 200 };
  const { rows: [batch] } = await pool.query<{ output_packages: number | null }>(
    "SELECT output_packages FROM drying_batches WHERE bakery_id = $1 AND id = $2 AND source_shift IS NOT NULL",
    [bakeryId, id],
  );
  if (!batch) return { status: 404, message: "Antrean pengolahan tidak ditemukan." };
  if (batch.output_packages === packages) return { status: 200 };
  return { status: 409, message: "Hasil pengolahan sudah dikonfirmasi. Muat ulang untuk melihat hasilnya." };
}
