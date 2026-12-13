import type { Router } from "express";
import type { Pool } from "pg";
import { catalogCode, MAX_PHOTO_BYTES, MAX_UNITS_PER_TRAY, type CatalogData, type CatalogProduct, type ProductInput, type RecipeLine } from "../shared/catalog";
import { isStockGrams, type MaterialStock } from "../shared/inventory";
import { isOperationCount } from "../shared/operations";
import { withTransaction } from "./database";
import { dayError } from "./day-transaction";
import { workspaceId } from "./workspace";

export async function readCatalog(pool: Pool, bakeryId: string): Promise<CatalogData> {
  const [products, materials] = await Promise.all([
    pool.query<CatalogProduct>(
      `SELECT p.code, p.name, p.kind, p.variety, p.photo_index AS "photoIndex", p.photo_data AS "photoData",
              p.units_per_tray AS "unitsPerTray",
              COALESCE((SELECT jsonb_agg(jsonb_build_object('materialCode', r.material_code, 'gramsPerTray', r.grams_per_tray)
                         ORDER BY r.material_code) FROM recipe_materials r
                         WHERE (r.bakery_id, r.product_code) = (p.bakery_id, p.code)), '[]'::jsonb) AS recipe
       FROM products p WHERE p.bakery_id = $1 ORDER BY p.photo_index NULLS LAST, p.name`, [bakeryId],
    ),
    pool.query<MaterialStock>(
      `SELECT code, name, stock_grams AS "stockGrams", cost_per_kg_idr AS "costPerKgIdr"
       FROM materials WHERE bakery_id = $1 ORDER BY name`, [bakeryId],
    ),
  ]);
  return { products: products.rows, materials: materials.rows };
}

function validPhoto(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 705_000) return false;
  const match = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) return false;
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > MAX_PHOTO_BYTES) return false;
  return match[1] === "png" ? bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
    : bytes.subarray(0, 3).toString("hex") === "ffd8ff";
}

function parseRecipe(input: unknown): RecipeLine[] | null {
  if (!Array.isArray(input) || input.length > 40) return null;
  const codes = new Set<string>();
  const recipe: RecipeLine[] = [];
  for (const row of input) {
    const materialCode: unknown = row?.materialCode;
    const gramsPerTray: unknown = row?.gramsPerTray;
    if (typeof materialCode !== "string" || !catalogCode.test(materialCode)
      || !isOperationCount(gramsPerTray) || gramsPerTray < 1 || codes.has(materialCode)) return null;
    codes.add(materialCode);
    recipe.push({ materialCode, gramsPerTray });
  }
  return recipe;
}

function parseProduct(input: Partial<ProductInput>, routeCode?: string): ProductInput | null {
  const { kind, photoData, unitsPerTray, openingUnits } = input;
  const code = routeCode ?? (typeof input.code === "string" ? input.code.trim().toUpperCase() : "");
  const name = typeof input.name === "string" ? input.name.trim() : "";
  const variety = typeof input.variety === "string" ? input.variety.trim() : "";
  if (!catalogCode.test(code) || !name || name.length > 80 || variety.length > 100
    || (kind !== "Manis" && kind !== "Gurih" && kind !== "Olahan")
    || !isOperationCount(unitsPerTray) || unitsPerTray < 1 || unitsPerTray > MAX_UNITS_PER_TRAY
    || (photoData !== undefined && !validPhoto(photoData)) || !isOperationCount(openingUnits)) return null;
  const recipe = parseRecipe(input.recipe);
  if (!recipe || (kind === "Olahan" && (recipe.length || openingUnits))) return null;
  return { code, name, variety, kind, unitsPerTray: kind === "Olahan" ? 1 : unitsPerTray, photoData, recipe, openingUnits };
}

function saveProduct(pool: Pool, bakeryId: string, product: ProductInput, creating: boolean) {
  return withTransaction(pool, async (client) => {
    const { code, name, variety, kind, unitsPerTray, photoData, recipe, openingUnits } = product;
    const day = await client.query<{ date: string; closed: boolean }>(
      `SELECT business_date::text AS date, closed_at IS NOT NULL AS closed FROM production_days
       WHERE bakery_id = $1 ORDER BY business_date DESC LIMIT 1 FOR UPDATE`, [bakeryId],
    );
    const currentDay = day.rows[0];
    if (creating && openingUnits && currentDay?.closed) return dayError(409, "Mulai hari baru sebelum memasukkan stok awal.");

    const known = await client.query(
      "SELECT code FROM materials WHERE bakery_id = $1 AND code = ANY($2::text[])",
      [bakeryId, recipe.map(({ materialCode }) => materialCode)],
    );
    if (known.rowCount !== recipe.length) return dayError(400, "Pilih bahan dari persediaan bakery ini.");
    if (creating) {
      const saved = await client.query(
        `INSERT INTO products (bakery_id, code, name, kind, variety, units_per_tray, photo_data)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
        [bakeryId, code, name, kind, variety, unitsPerTray, photoData ?? null],
      );
      if (!saved.rowCount) return dayError(409, "Kode produk sudah dipakai.");
      if (kind !== "Olahan" && currentDay && !currentDay.closed) {
        await client.query(
          `INSERT INTO daily_product_results (bakery_id, business_date, product_code, opening_units, morning_units, produced_units, sold_units)
           VALUES ($1, $2, $3, $4, 0, 0, 0)`, [bakeryId, currentDay.date, code, openingUnits],
        );
      }
    } else {
      const saved = await client.query(
        `UPDATE products SET name = $3, kind = $4, variety = $5, units_per_tray = $6, photo_data = COALESCE($7, photo_data)
         WHERE bakery_id = $1 AND code = $2 AND (kind = 'Olahan') = ($4 = 'Olahan')`,
        [bakeryId, code, name, kind, variety, unitsPerTray, photoData ?? null],
      );
      if (!saved.rowCount) return dayError(409, "Produk tidak ditemukan atau kategori olahan tidak dapat diubah.");
    }
    await client.query("DELETE FROM recipe_materials WHERE bakery_id = $1 AND product_code = $2", [bakeryId, code]);
    await client.query(
      `INSERT INTO recipe_materials (bakery_id, product_code, material_code, grams_per_tray)
       SELECT $1, $2, line."materialCode", line."gramsPerTray"
       FROM jsonb_to_recordset($3::jsonb) AS line("materialCode" text, "gramsPerTray" integer)`,
      [bakeryId, code, JSON.stringify(recipe)],
    );
    return { status: creating ? 201 : 200, code };
  });
}

export function mountCatalog(api: Router, pool: Pool) {
  api.get("/catalog", async (_request, response) => { response.json(await readCatalog(pool, workspaceId(response))); });
  api.post("/catalog", async (request, response) => {
    const product = parseProduct(request.body ?? {});
    if (!product) return response.status(400).json({ message: "Periksa identitas, foto JPG/PNG, jumlah roti, dan takaran resep." });
    const { status, ...result } = await saveProduct(pool, workspaceId(response), product, true);
    return response.status(status).json(result);
  });
  api.put("/catalog/:code", async (request, response) => {
    const product = parseProduct(request.body ?? {}, request.params.code);
    if (!product) return response.status(400).json({ message: "Periksa identitas, foto JPG/PNG, jumlah roti, dan takaran resep." });
    const { status, ...result } = await saveProduct(pool, workspaceId(response), product, false);
    return response.status(status).json(result);
  });
  api.post("/inventory/materials", async (request, response) => {
    const { code, name, stockGrams, costPerKgIdr } = request.body ?? {};
    if (typeof code !== "string" || !catalogCode.test(code) || typeof name !== "string" || !name.trim() || name.trim().length > 80
      || !isStockGrams(stockGrams) || !isStockGrams(costPerKgIdr)) {
      return response.status(400).json({ message: "Isi kode, nama bahan, saldo awal, dan harga per kg yang valid." });
    }
    const result = await pool.query(
      `INSERT INTO materials (bakery_id, code, name, stock_grams, cost_per_kg_idr)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
      [workspaceId(response), code, name.trim(), stockGrams, costPerKgIdr],
    );
    return result.rowCount ? response.status(201).json({ code })
      : response.status(409).json({ message: "Kode bahan sudah dipakai." });
  });
  api.put("/inventory/materials/:code/price", async (request, response) => {
    const price: unknown = request.body?.costPerKgIdr;
    if (!isStockGrams(price)) return response.status(400).json({ message: "Harga per kg harus berupa rupiah utuh." });
    const result = await pool.query(
      "UPDATE materials SET cost_per_kg_idr = $3 WHERE bakery_id = $1 AND code = $2",
      [workspaceId(response), request.params.code, price],
    );
    return result.rowCount ? response.json({ costPerKgIdr: price })
      : response.status(404).json({ message: "Bahan tidak ditemukan." });
  });
}
