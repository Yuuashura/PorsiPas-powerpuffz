import type { Router } from "express";
import type { Pool, PoolClient } from "pg";
import { workspaceId } from "./access/sessions";
import { withBakeryTransaction } from "./database";
import { sendOperationResult } from "./http";

const stillReferenced = "23503";
const alreadyUsed = {
  status: 409,
  message: "Produk ini sudah tercatat di produksi, penjualan, olahan, atau laporan. Produk tetap disimpan supaya catatan itu utuh.",
};

/** What a shop prepares for a product before it is used: the recipe, earlier sales typed in by hand, and the plan and empty row of an open day. */
async function removePreparation(client: PoolClient, product: [bakeryId: string, code: string]) {
  await client.query("DELETE FROM recipe_materials WHERE bakery_id = $1 AND product_code = $2", product);
  await client.query("DELETE FROM sales_history_imports WHERE bakery_id = $1 AND product_code = $2", product);
  await client.query(
    `DELETE FROM production_plan p USING production_days d
     WHERE (d.bakery_id, d.business_date) = (p.bakery_id, p.business_date) AND d.closed_at IS NULL AND p.bakery_id = $1 AND p.product_code = $2`, product);
  await client.query(
    `DELETE FROM daily_product_results r USING production_days d
     WHERE (d.bakery_id, d.business_date) = (r.bakery_id, r.business_date) AND d.closed_at IS NULL AND r.bakery_id = $1 AND r.product_code = $2
       AND r.morning_units + r.produced_units + r.sold_units = 0 AND r.stockout_at IS NULL
       AND (r.opening_units = 0 OR r.morning_confirmed_at IS NULL)`, product);
}

/** The foreign keys decide whether a product was used, so a new table that records products is covered as well. */
export async function removeProduct(pool: Pool, bakeryId: string, code: string) {
  try {
    return await withBakeryTransaction(pool, bakeryId, async (client) => {
      await removePreparation(client, [bakeryId, code]);
      const { rowCount } = await client.query("DELETE FROM products WHERE bakery_id = $1 AND code = $2", [bakeryId, code]);
      return rowCount ? { status: 200 } : { status: 404, message: "Produk tidak ditemukan." };
    });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === stillReferenced) return alreadyUsed;
    throw error;
  }
}

export function mountProductRemoval(api: Router, pool: Pool) {
  api.delete("/catalog/:code", async (request, response) => {
    sendOperationResult(response, await removeProduct(pool, workspaceId(response), request.params.code));
  });
}
