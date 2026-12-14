import type { Pool } from "pg";
import type { DryingData } from "../shared/contracts";

export async function readDryStock(pool: Pool, bakeryId: string) {
  const { rows } = await pool.query<{ pieces: number }>(
    `SELECT COALESCE(sum(output_pieces), 0)::int AS pieces
     FROM drying_batches WHERE bakery_id = $1`,
    [bakeryId],
  );
  return rows[0].pieces;
}

export async function readDrying(pool: Pool, bakeryId: string, batchId?: string): Promise<DryingData> {
  const { rows } = await pool.query<DryingData>(
    `WITH prepared_batches AS (
       SELECT b.* FROM drying_batches b
       JOIN production_days d USING (bakery_id, business_date)
       WHERE b.bakery_id = $1
         AND (b.confirmed_at IS NOT NULL OR d.closed_at IS NOT NULL)
         AND EXISTS (SELECT 1 FROM drying_inputs i
                     WHERE (i.bakery_id, i.batch_id) = (b.bakery_id, b.id))
     ), current_batch AS (
       SELECT b.id, b.business_date::text AS "businessDate", b.output_pieces AS "outputPieces",
              b.confirmed_at AS "confirmedAt", d.discarded_units AS "discardedUnits",
              d.waste_cost_idr AS "wasteCostIdr",
              jsonb_build_object('code', p.code, 'name', p.name, 'kind', p.kind,
                'variety', p.variety, 'photoIndex', p.photo_index, 'photoData', p.photo_data) AS "outputProduct",
              COALESCE((
                SELECT jsonb_agg(jsonb_build_object('code', s.code, 'name', s.name,
                  'kind', s.kind, 'variety', s.variety, 'photoIndex', s.photo_index, 'photoData', s.photo_data,
                  'inputUnits', i.input_units, 'origins', COALESCE((
                    SELECT jsonb_agg(jsonb_build_object('originDate', lot.origin_date::text, 'units', lot.processed_units)
                                     ORDER BY lot.origin_date, lot.origin_at)
                    FROM bread_lots lot WHERE (lot.bakery_id, lot.business_date, lot.product_code)
                      = (b.bakery_id, b.business_date, i.product_code) AND lot.processed_units > 0
                  ), '[]'::jsonb)) ORDER BY s.photo_index)
                FROM drying_inputs i
                JOIN products s ON (s.bakery_id, s.code) = (i.bakery_id, i.product_code)
                WHERE (i.bakery_id, i.batch_id) = (b.bakery_id, b.id)
              ), '[]'::jsonb) AS sources
       FROM prepared_batches b
       JOIN production_days d USING (bakery_id, business_date)
       JOIN products p ON (p.bakery_id, p.code) = (b.bakery_id, b.product_code)
       WHERE ($2::text IS NULL OR b.id = $2)
       ORDER BY b.business_date DESC, b.id DESC
       LIMIT 1
     )
     SELECT (SELECT to_jsonb(current_batch) FROM current_batch) AS batch,
            COALESCE((SELECT jsonb_agg(jsonb_build_object('id', id, 'businessDate', business_date::text)
                         ORDER BY business_date) FROM prepared_batches WHERE confirmed_at IS NULL), '[]'::jsonb)
              AS "pendingBatches",
            COALESCE(sum(output_pieces), 0)::int AS "dryStockPieces"
     FROM drying_batches WHERE bakery_id = $1`,
    [bakeryId, batchId ?? null],
  );
  return rows[0];
}

export async function confirmDrying(
  pool: Pool,
  bakeryId: string,
  batchId: string,
  outputPieces: number,
) {
  // Confirm a prepared batch once. Stock is summed from confirmed output.
  const recorded = await pool.query<{ outputPieces: number }>(
    `UPDATE drying_batches b
     SET output_pieces = $3, confirmed_at = now()
     WHERE b.bakery_id = $1 AND b.id = $2 AND b.output_pieces IS NULL
       AND EXISTS (SELECT 1 FROM production_days d
                   WHERE (d.bakery_id, d.business_date) = (b.bakery_id, b.business_date)
                     AND d.closed_at IS NOT NULL)
       AND EXISTS (SELECT 1 FROM drying_inputs i
                   WHERE (i.bakery_id, i.batch_id) = (b.bakery_id, b.id))
     RETURNING output_pieces AS "outputPieces"`,
    [bakeryId, batchId, outputPieces],
  );
  if (recorded.rowCount) return "saved";

  const previous = await pool.query<{ outputPieces: number | null }>(
    `SELECT output_pieces AS "outputPieces"
     FROM drying_batches WHERE bakery_id = $1 AND id = $2`,
    [bakeryId, batchId],
  );
  const batch = previous.rows[0];
  if (!batch) return "missing";
  if (batch.outputPieces === outputPieces) return "saved";
  return batch.outputPieces === null ? "empty" : "confirmed";
}
