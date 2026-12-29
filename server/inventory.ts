import type { Pool, PoolClient } from "pg";
import {
  isStockGrams, stockAfterAdjustment, type InventoryData, type MaterialStock, type StockAdjustment, type StockMovement,
} from "../shared/inventory";
import { withBakeryTransaction } from "./database";
import { readProductionDayStatus } from "./shift-flow/shifts";

const movementFields = `a.id, a.material_code AS "materialCode", a.kind, a.note,
  a.before_grams AS "beforeGrams", a.after_grams AS "afterGrams", a.recorded_at AS "recordedAt"`;

export async function readMaterials(pool: Pool, bakeryId: string) {
  const { rows } = await pool.query<MaterialStock>(
    `SELECT code, name, stock_grams AS "stockGrams", cost_per_kg_idr AS "costPerKgIdr"
     FROM materials WHERE bakery_id = $1 ORDER BY name, code`, [bakeryId],
  );
  return rows;
}

export async function readInventory(pool: Pool, bakeryId: string): Promise<InventoryData> {
  const [materials, movements] = await Promise.all([
    readMaterials(pool, bakeryId),
    pool.query<StockMovement>(
      `WITH history AS (
         SELECT id::text, bakery_id, material_code, kind, note, before_grams, after_grams, recorded_at
         FROM material_stock_adjustments WHERE bakery_id = $1
         UNION ALL
         SELECT concat(business_date, '/', material_code), bakery_id, material_code, 'usage', '', before_grams,
                before_grams - used_grams, recorded_at
         FROM daily_material_usage WHERE bakery_id = $1 AND used_grams > 0
         UNION ALL
         SELECT concat(stage.id, '/', material.code), stage.bakery_id, material.code, 'usage', '',
                material."beforeGrams", material."beforeGrams" - material.grams, stage.confirmed_at
         FROM production_stages stage
         CROSS JOIN LATERAL jsonb_to_recordset(stage.material_usage) AS material(code text, grams integer, "beforeGrams" integer)
         WHERE stage.bakery_id = $1 AND material."beforeGrams" IS NOT NULL AND material.grams > 0
       )
       SELECT ${movementFields}, m.name AS "materialName" FROM history a
       JOIN materials m ON (m.bakery_id, m.code) = (a.bakery_id, a.material_code)
       ORDER BY a.recorded_at DESC, a.id DESC LIMIT 20`,
      [bakeryId],
    ),
  ]);
  return { materials, movements: movements.rows };
}

export async function registerMaterial(pool: Pool, bakeryId: string, material: MaterialStock) {
  const inserted = await pool.query(
    `INSERT INTO materials (bakery_id, code, name, stock_grams, cost_per_kg_idr)
     VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
    [bakeryId, material.code, material.name, material.stockGrams, material.costPerKgIdr ?? null],
  );
  return Boolean(inserted.rowCount);
}

async function readSavedAdjustment(client: PoolClient, bakeryId: string, adjustmentId: string) {
  const { rows } = await client.query<Omit<StockMovement, "materialName">>(
    `SELECT ${movementFields} FROM material_stock_adjustments a WHERE a.bakery_id = $1 AND a.id = $2`,
    [bakeryId, adjustmentId],
  );
  return rows[0];
}

function replayAdjustmentResult(movement: Awaited<ReturnType<typeof readSavedAdjustment>>, adjustment: StockAdjustment) {
  const matchesRequest = movement.materialCode === adjustment.materialCode && movement.kind === adjustment.kind
    && movement.note === adjustment.note
    && movement.afterGrams === stockAfterAdjustment(movement.beforeGrams, adjustment.kind, adjustment.grams)
    && (adjustment.kind === "receipt" || adjustment.expectedGrams === movement.beforeGrams);
  return matchesRequest ? { status: 200 } : { status: 409, message: "Perubahan stok dengan identitas ini sudah tercatat dengan data berbeda." };
}

export function adjustMaterialStock(pool: Pool, bakeryId: string, adjustment: StockAdjustment) {
  return withBakeryTransaction(pool, bakeryId, async (client) => {
    const { id: adjustmentId, materialCode, kind, grams, note } = adjustment;
    const { rows } = await client.query<{ stockGrams: number }>(
      `SELECT stock_grams AS "stockGrams" FROM materials WHERE bakery_id = $1 AND code = $2 FOR UPDATE`,
      [bakeryId, materialCode],
    );
    const material = rows[0];
    if (!material) return { status: 404, message: "Bahan tidak ditemukan." };

    const previousAdjustment = await readSavedAdjustment(client, bakeryId, adjustmentId);
    if (previousAdjustment) return replayAdjustmentResult(previousAdjustment, adjustment);
    if (adjustment.kind === "correction" && adjustment.expectedGrams !== material.stockGrams) {
      return { status: 409, message: "Stok berubah sejak formulir dibuka. Muat ulang stok sebelum mengoreksi." };
    }

    const resultingStockGrams = stockAfterAdjustment(material.stockGrams, kind, grams);
    if (!isStockGrams(resultingStockGrams)) return { status: 400, message: "Stok akhir melebihi batas pencatatan." };
    if (resultingStockGrams === material.stockGrams) return { status: 400, message: "Jumlah stok belum berubah." };

    const { rows: [planningDay] } = await client.query<{ businessDate: string | null }>(
      `SELECT max(d.business_date)::text AS "businessDate" FROM production_days d
       JOIN bakeries b ON b.id = d.bakery_id WHERE b.id = $1 AND b.operation_mode = 'planning'`, [bakeryId],
    );
    const businessDate = planningDay.businessDate ?? (await readProductionDayStatus(client, bakeryId)).businessDate;
    await client.query(
      `INSERT INTO material_stock_adjustments (bakery_id, id, material_code, kind, before_grams, after_grams, note, business_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [bakeryId, adjustmentId, materialCode, kind, material.stockGrams, resultingStockGrams, note, businessDate],
    );

    await client.query(
      "UPDATE materials SET stock_grams = $3 WHERE bakery_id = $1 AND code = $2",
      [bakeryId, materialCode, resultingStockGrams],
    );
    return { status: 200 };
  });
}
