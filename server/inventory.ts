import type { Pool, PoolClient } from "pg";
import {
  isStockGrams, stockAfterAdjustment, type MaterialStock, type StockAdjustment, type StockMovement,
} from "../shared/inventory";
import { withBakeryTransaction } from "./database";

const movementFields = `a.id, a.material_code AS "materialCode", a.kind, a.note,
  a.before_grams AS "beforeGrams", a.after_grams AS "afterGrams", a.cost_per_kg_idr AS "costPerKgIdr", a.recorded_at AS "recordedAt"`;

export async function readMaterials(pool: Pool, bakeryId: string) {
  const { rows } = await pool.query<MaterialStock>(
    `SELECT code, name, stock_grams AS "stockGrams", cost_per_kg_idr AS "costPerKgIdr"
     FROM materials WHERE bakery_id = $1 ORDER BY name, code`, [bakeryId],
  );
  return rows;
}

/** Received, corrected and used material of one bakery, newest first. A kind narrows the list. */
export const movementsQuery = `
  WITH history AS (
    SELECT id::text, bakery_id, material_code, kind, note, before_grams, after_grams, cost_per_kg_idr, recorded_at
    FROM material_stock_adjustments WHERE bakery_id = $1
    UNION ALL
    SELECT concat(business_date, '/', material_code), bakery_id, material_code, 'usage', '', before_grams,
           before_grams - used_grams, NULL, recorded_at
    FROM daily_material_usage WHERE bakery_id = $1 AND used_grams > 0
    UNION ALL
    SELECT concat(stage.id, '/', material.code), stage.bakery_id, material.code, 'usage', 'Untuk ' || product.name,
           material."beforeGrams", material."beforeGrams" - material.grams, NULL, stage.confirmed_at
    FROM production_stages stage
    JOIN products product ON (product.bakery_id, product.code) = (stage.bakery_id, stage.product_code)
    CROSS JOIN LATERAL jsonb_to_recordset(stage.material_usage) AS material(code text, grams integer, "beforeGrams" integer)
    WHERE stage.bakery_id = $1 AND material."beforeGrams" IS NOT NULL AND material.grams > 0
  )
  SELECT ${movementFields}, m.name AS "materialName" FROM history a
  JOIN materials m ON (m.bakery_id, m.code) = (a.bakery_id, a.material_code)
  WHERE $2::text IS NULL OR a.kind = $2
  ORDER BY a.recorded_at DESC, a.id DESC`;

export async function registerMaterial(pool: Pool, bakeryId: string, material: MaterialStock) {
  const inserted = await pool.query(
    `INSERT INTO materials (bakery_id, code, name, stock_grams, cost_per_kg_idr)
     VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
    [bakeryId, material.code, material.name, material.stockGrams, material.costPerKgIdr ?? null],
  );
  return Boolean(inserted.rowCount);
}

/** The day a shop is working on: its newest day, its open shift, or today when neither has begun. */
async function readBusinessDate(client: PoolClient, bakeryId: string) {
  const { rows: [{ businessDate }] } = await client.query<{ businessDate: string }>(
    `SELECT COALESCE(
       (SELECT max(business_date) FROM production_days WHERE bakery_id = b.id AND b.operation_mode = 'planning'),
       (SELECT max(business_date) FROM production_shifts WHERE bakery_id = b.id AND ended_at IS NULL),
       (now() AT TIME ZONE b.timezone)::date
     )::text AS "businessDate" FROM bakeries b WHERE b.id = $1`, [bakeryId],
  );
  return businessDate;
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
    && (adjustment.kind === "receipt" ? adjustment.costPerKgIdr === movement.costPerKgIdr : adjustment.expectedGrams === movement.beforeGrams);
  return matchesRequest ? { status: 200 } : { status: 409, message: "Perubahan stok dengan identitas ini sudah tercatat dengan data berbeda." };
}

export function adjustMaterialStock(pool: Pool, bakeryId: string, adjustment: StockAdjustment) {
  return withBakeryTransaction(pool, bakeryId, async (client) => {
    const { id: adjustmentId, materialCode, kind, grams, note } = adjustment;
    const costPerKgIdr = adjustment.kind === "receipt" ? adjustment.costPerKgIdr : null;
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

    const businessDate = await readBusinessDate(client, bakeryId);
    await client.query(
      `INSERT INTO material_stock_adjustments (bakery_id, id, material_code, kind, before_grams, after_grams, note, business_date, cost_per_kg_idr)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [bakeryId, adjustmentId, materialCode, kind, material.stockGrams, resultingStockGrams, note, businessDate, costPerKgIdr],
    );

    // The latest purchase sets the price for later calculations. Earlier purchases keep theirs in the history.
    await client.query(
      "UPDATE materials SET stock_grams = $3, cost_per_kg_idr = COALESCE($4, cost_per_kg_idr) WHERE bakery_id = $1 AND code = $2",
      [bakeryId, materialCode, resultingStockGrams, costPerKgIdr],
    );
    return { status: 200 };
  });
}

/** Recipes and finished production need the material, so only one that was never used can go. Its own purchases and corrections go with it. */
export function removeMaterial(pool: Pool, bakeryId: string, code: string) {
  return withBakeryTransaction(pool, bakeryId, async (client) => {
    const material = [bakeryId, code];
    const { rows: recipes } = await client.query<{ name: string }>(
      `SELECT p.name FROM recipe_materials r JOIN products p ON (p.bakery_id, p.code) = (r.bakery_id, r.product_code)
       WHERE r.bakery_id = $1 AND r.material_code = $2 ORDER BY p.name`, material,
    );
    if (recipes.length) return { status: 409, message: describeRecipes(recipes.map(({ name }) => name)) };
    const { rowCount: used } = await client.query(
      `SELECT 1 FROM daily_material_usage WHERE bakery_id = $1 AND material_code = $2 AND used_grams > 0
       UNION ALL SELECT 1 FROM production_stages
       WHERE bakery_id = $1 AND material_usage @> jsonb_build_array(jsonb_build_object('code', $2::text)) LIMIT 1`, material,
    );
    if (used) return { status: 409, message: "Bahan ini sudah pernah dipakai untuk produksi. Bahan tetap disimpan supaya laporan utuh." };
    await client.query("DELETE FROM daily_material_usage WHERE bakery_id = $1 AND material_code = $2", material);
    await client.query("DELETE FROM material_stock_adjustments WHERE bakery_id = $1 AND material_code = $2", material);
    const { rowCount } = await client.query("DELETE FROM materials WHERE bakery_id = $1 AND code = $2", material);
    return rowCount ? { status: 200 } : { status: 404, message: "Bahan tidak ditemukan." };
  });
}

function describeRecipes(names: string[]) {
  const shown = names.slice(0, 3).join(", ");
  const others = names.length > 3 ? `, dan ${names.length - 3} produk lain` : "";
  return `Bahan ini masih dipakai di resep ${shown}${others}. Keluarkan dulu dari resepnya.`;
}
