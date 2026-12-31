import type { Router } from "express";
import type { Pool, PoolClient } from "pg";
import type { ProcessedBatch, ProcessedExitKind, ProcessedExitTotal, ProcessedStock } from "../../shared/processed-stock";
import type { ClosingSelection } from "../../shared/closing";
import { isRecordedUnitCount } from "../../shared/counts";
import { isBusinessDate } from "../../shared/operations";
import { withBakeryTransaction } from "../database";
import { isOperationId, refuse, sendOperationResult } from "../http";
import { sendPage } from "../paging";
import { workspaceId } from "../session-context";
import { dayError } from "./day-transaction";

export async function queueProcessedBatches(client: PoolClient, bakeryId: string, date: string, selections: ClosingSelection[]) {
  const lines = JSON.stringify(selections.filter(({ allocation }) => allocation.processed > 0)
    .map(({ productCode, targetCode, allocation }) => ({ productCode, targetCode, inputUnits: allocation.processed })));
  await client.query(
    `WITH chosen AS (
       SELECT * FROM jsonb_to_recordset($3::jsonb) AS line("productCode" text, "targetCode" text, "inputUnits" int)
     ), batches AS (
       INSERT INTO drying_batches (bakery_id, id, business_date, product_code, output_unit)
       SELECT $1, 'olahan-' || $2::date || '-' || p.code, $2, p.code, p.stock_unit
       FROM products p
       WHERE p.bakery_id = $1 AND p.code IN (SELECT "targetCode" FROM chosen)
       RETURNING id, product_code
     )
     INSERT INTO drying_inputs (bakery_id, batch_id, product_code, input_units)
     SELECT $1, b.id, c."productCode", c."inputUnits"
     FROM chosen c JOIN batches b ON b.product_code = c."targetCode"`,
    [bakeryId, date, lines],
  );
}

export async function readProcessedProducts(database: Pool | PoolClient, bakeryId: string) {
  const { rows } = await database.query<ProcessedStock>(
    `SELECT p.code, p.name, p.stock_unit AS unit, (COALESCE(yield.units, 0) - COALESCE(exits.units, 0))::int AS "availableUnits"
     FROM products p
     LEFT JOIN LATERAL (
       SELECT sum(output_units) AS units FROM drying_batches WHERE bakery_id = p.bakery_id AND product_code = p.code
     ) yield ON true
     LEFT JOIN LATERAL (
       SELECT sum(units) AS units FROM processed_stock_exits WHERE bakery_id = p.bakery_id AND product_code = p.code
     ) exits ON true
     WHERE p.bakery_id = $1 AND p.kind = 'Olahan' AND p.stock_unit IS NOT NULL ORDER BY p.name, p.code`,
    [bakeryId],
  );
  return rows;
}

/** Batches that still wait for a result come first. A date or a batch id narrows the list. */
const batchesQuery = `
  SELECT b.id, b.business_date::text AS "businessDate", b.product_code AS "productCode", target.name AS "productName",
         b.output_unit AS unit, b.output_units AS "outputUnits",
         jsonb_agg(jsonb_build_object('productCode', source.code, 'name', source.name, 'units', i.input_units) ORDER BY source.name) AS inputs
  FROM drying_batches b
  JOIN products target ON (target.bakery_id, target.code) = (b.bakery_id, b.product_code)
  JOIN drying_inputs i ON (i.bakery_id, i.batch_id) = (b.bakery_id, b.id)
  JOIN products source ON (source.bakery_id, source.code) = (i.bakery_id, i.product_code)
  WHERE b.bakery_id = $1 AND b.output_unit IS NOT NULL
    AND ($2::date IS NULL OR b.business_date = $2) AND ($3::text IS NULL OR b.id = $3)
  GROUP BY b.bakery_id, b.id, target.name
  ORDER BY (b.output_units IS NULL) DESC, b.business_date DESC, target.name, b.id`;

export async function readProcessedBatches(pool: Pool, bakeryId: string, date: string) {
  return (await pool.query<ProcessedBatch>(batchesQuery, [bakeryId, date, null])).rows;
}

export async function readProcessedExits(pool: Pool, bakeryId: string, date: string) {
  const { rows } = await pool.query<ProcessedExitTotal>(
    `SELECT p.code AS "productCode", p.name, p.stock_unit AS unit,
            COALESCE(sum(e.units) FILTER (WHERE e.kind = 'sale'), 0)::float8 AS "soldUnits",
            COALESCE(sum(e.units) FILTER (WHERE e.kind = 'other'), 0)::float8 AS "otherUnits"
     FROM processed_stock_exits e JOIN products p ON (p.bakery_id, p.code) = (e.bakery_id, e.product_code)
     WHERE e.bakery_id = $1 AND e.business_date = $2 GROUP BY p.bakery_id, p.code ORDER BY p.name`, [bakeryId, date],
  );
  return rows;
}

function confirmOutput(pool: Pool, bakeryId: string, batchId: string, units: number) {
  return withBakeryTransaction(pool, bakeryId, async (client) => {
    const { rows: [batch] } = await client.query<{ outputUnits: number | null }>(
      `SELECT b.output_units AS "outputUnits" FROM drying_batches b
       JOIN production_days d ON (d.bakery_id, d.business_date) = (b.bakery_id, b.business_date)
       WHERE b.bakery_id = $1 AND b.id = $2 AND b.output_unit IS NOT NULL AND d.closed_at IS NOT NULL`,
      [bakeryId, batchId],
    );
    if (!batch) return dayError(404, "Antrean olahan tidak ditemukan.");
    if (batch.outputUnits !== null) return batch.outputUnits === units ? { status: 200 }
      : dayError(409, "Hasil olahan sudah dikonfirmasi dengan jumlah berbeda.");
    await client.query(
      "UPDATE drying_batches SET output_units = $3, output_recorded_at = now() WHERE bakery_id = $1 AND id = $2",
      [bakeryId, batchId, units],
    );
    return { status: 200 };
  });
}

function recordProcessedExit(pool: Pool, bakeryId: string, exit: {
  id: string; productCode: string; units: number; kind: ProcessedExitKind;
}) {
  const { id, productCode, units, kind } = exit;
  return withBakeryTransaction(pool, bakeryId, async (client) => {
    const { rows: [saved] } = await client.query<{ same: boolean }>(
      `SELECT product_code = $3 AND units = $4 AND kind = $5 AS same
       FROM processed_stock_exits WHERE bakery_id = $1 AND id = $2`,
      [bakeryId, id, productCode, units, kind],
    );
    if (saved) return saved.same ? { status: 200 } : dayError(409, "Stok keluar ini sudah tersimpan dengan isi berbeda.");
    const product = (await readProcessedProducts(client, bakeryId)).find(({ code }) => code === productCode);
    if (!product) return dayError(404, "Produk olahan tidak ditemukan.");
    if (units > product.availableUnits) return dayError(409, "Jumlah keluar melebihi stok olahan.");
    await client.query(
      `INSERT INTO processed_stock_exits (bakery_id, id, product_code, business_date, units, kind)
       SELECT $1, $2, $3, max(business_date), $4, $5 FROM production_days WHERE bakery_id = $1`,
      [bakeryId, id, productCode, units, kind],
    );
    return { status: 201 };
  });
}

export function mountProcessedStock(api: Router, pool: Pool) {
  api.get("/drying", async (request, response) => {
    const { date = null, batch = null } = request.query;
    if (date !== null && !isBusinessDate(date)) return refuse(response, "Tanggal olahan tidak valid.");
    if (batch !== null && typeof batch !== "string") return refuse(response, "Olahan tidak valid.");
    return sendPage<ProcessedBatch>(request, response, pool, { text: batchesQuery, values: [workspaceId(response), date, batch] });
  });
  api.get("/drying/stock", async (_request, response) => { response.json(await readProcessedProducts(pool, workspaceId(response))); });

  api.post("/drying/:id/confirm", async (request, response) => {
    const outputUnits: unknown = request.body?.outputUnits;
    if (!isRecordedUnitCount(outputUnits)) return refuse(response, "Isi hasil olahan dengan bilangan bulat.");
    return sendOperationResult(response, await confirmOutput(pool, workspaceId(response), request.params.id, outputUnits));
  });

  api.post("/drying/exits", async (request, response) => {
    const { id, productCode, units, kind } = request.body ?? {};
    if (!isOperationId(id) || typeof productCode !== "string" || !isRecordedUnitCount(units) || units === 0
      || (kind !== "sale" && kind !== "other")) {
      return refuse(response, "Pilih produk olahan, jenis pengeluaran, dan jumlah keluar.");
    }
    return sendOperationResult(response, await recordProcessedExit(pool, workspaceId(response), { id, productCode, units, kind }));
  });
}
