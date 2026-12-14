import type { Pool, PoolClient } from "pg";
import {
  isStockGrams, stockAfterAdjustment, type InventoryData, type MaterialStock, type StockAdjustment, type StockMovement,
} from "../shared/inventory";
import { readDayStatus, withShiftTransaction } from "./shifts";

const movementFields = `a.id, a.material_code AS "materialCode", a.kind, a.note,
  a.before_grams AS "beforeGrams", a.after_grams AS "afterGrams", a.recorded_at AS "recordedAt"`;

export async function readMaterials(pool: Pool, bakeryId: string) {
  const { rows } = await pool.query<MaterialStock>(
    `SELECT code, name, stock_grams AS "stockGrams" FROM materials WHERE bakery_id = $1 ORDER BY name, code`, [bakeryId],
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
       )
       SELECT ${movementFields}, m.name AS "materialName" FROM history a
       JOIN materials m ON (m.bakery_id, m.code) = (a.bakery_id, a.material_code)
       ORDER BY a.recorded_at DESC, a.id DESC LIMIT 20`,
      [bakeryId],
    ),
  ]);
  return { materials, movements: movements.rows };
}

async function savedMovement(client: PoolClient, bakeryId: string, id: string) {
  const { rows } = await client.query<Omit<StockMovement, "materialName">>(
    `SELECT ${movementFields} FROM material_stock_adjustments a WHERE a.bakery_id = $1 AND a.id = $2`,
    [bakeryId, id],
  );
  return rows[0];
}

function repeatOutcome(movement: Awaited<ReturnType<typeof savedMovement>>, adjustment: StockAdjustment) {
  const same = movement.materialCode === adjustment.materialCode && movement.kind === adjustment.kind
    && movement.note === adjustment.note
    && movement.afterGrams === stockAfterAdjustment(movement.beforeGrams, adjustment.kind, adjustment.grams)
    && (adjustment.kind === "receipt" || adjustment.expectedGrams === movement.beforeGrams);
  return same ? { status: 200 } : { status: 409, message: "Perubahan stok dengan identitas ini sudah tercatat dengan data berbeda." };
}

export function adjustMaterialStock(pool: Pool, bakeryId: string, adjustment: StockAdjustment) {
  return withShiftTransaction(pool, bakeryId, async (client) => {
    const { id, materialCode, kind, grams, note } = adjustment;
    const { rows } = await client.query<{ stockGrams: number }>(
      `SELECT stock_grams AS "stockGrams" FROM materials WHERE bakery_id = $1 AND code = $2 FOR UPDATE`,
      [bakeryId, materialCode],
    );
    const material = rows[0];
    if (!material) return { status: 404, message: "Bahan tidak ditemukan." };

    const previous = await savedMovement(client, bakeryId, id);
    if (previous) return repeatOutcome(previous, adjustment);
    if (adjustment.kind === "correction" && adjustment.expectedGrams !== material.stockGrams) {
      return { status: 409, message: "Stok berubah sejak formulir dibuka. Muat ulang stok sebelum mengoreksi." };
    }

    const nextGrams = stockAfterAdjustment(material.stockGrams, kind, grams);
    if (!isStockGrams(nextGrams)) return { status: 400, message: "Stok akhir melebihi batas pencatatan." };
    if (nextGrams === material.stockGrams) return { status: 400, message: "Jumlah stok belum berubah." };

    const { businessDate } = await readDayStatus(client, bakeryId);
    await client.query(
      `INSERT INTO material_stock_adjustments (bakery_id, id, material_code, kind, before_grams, after_grams, note, business_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [bakeryId, id, materialCode, kind, material.stockGrams, nextGrams, note, businessDate],
    );

    await client.query(
      "UPDATE materials SET stock_grams = $3 WHERE bakery_id = $1 AND code = $2",
      [bakeryId, materialCode, nextGrams],
    );
    return { status: 200 };
  });
}
