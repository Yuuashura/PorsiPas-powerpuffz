import type { Router } from "express";
import type { Pool, PoolClient } from "pg";
import {
  isCatalogCode, isRecipeGramsPerTray, MAX_RECIPE_LINES, MAX_UNITS_PER_TRAY,
  type PlanningCatalogData, type CatalogProduct, type PlanningProductInput, type RecipeLine,
} from "../../shared/catalog";
import { processedStockUnit } from "../../shared/processed-stock";
import { isIntegerInRange, isRecordedUnitCount } from "../../shared/counts";
import { isCostIdr, type PricedMaterial } from "../../shared/inventory";
import { withBakeryTransaction } from "../database";
import { parseProductIdentity, productFields } from "../catalog";
import { refuse, sendOperationResult } from "../http";
import { dayError } from "./day-transaction";
import { workspaceId } from "../access/sessions";

async function readCatalog(pool: Pool, bakeryId: string): Promise<PlanningCatalogData> {
  const [products, materials] = await Promise.all([
    pool.query<CatalogProduct>(
      `SELECT ${productFields}, p.stock_unit AS "stockUnit",
              p.units_per_tray AS "unitsPerTray",
              COALESCE((SELECT jsonb_agg(jsonb_build_object('materialCode', r.material_code, 'gramsPerTray', r.grams_per_tray)
                         ORDER BY r.material_code) FROM recipe_materials r
                         WHERE (r.bakery_id, r.product_code) = (p.bakery_id, p.code)), '[]'::jsonb) AS recipe
       FROM products p WHERE p.bakery_id = $1 ORDER BY p.photo_index NULLS LAST, p.name`, [bakeryId],
    ),
    pool.query<PricedMaterial>(
      `SELECT code, name, stock_grams AS "stockGrams", cost_per_kg_idr AS "costPerKgIdr"
       FROM materials WHERE bakery_id = $1 ORDER BY name`, [bakeryId],
    ),
  ]);
  return { products: products.rows, materials: materials.rows };
}

function parseRecipe(input: unknown): RecipeLine[] | null {
  if (!Array.isArray(input) || input.length > MAX_RECIPE_LINES) return null;
  const codes = new Set<string>();
  const recipe: RecipeLine[] = [];
  for (const row of input) {
    const materialCode: unknown = row?.materialCode;
    const gramsPerTray: unknown = row?.gramsPerTray;
    if (!isCatalogCode(materialCode)
      || !isRecipeGramsPerTray(gramsPerTray) || codes.has(materialCode)) return null;
    codes.add(materialCode);
    recipe.push({ materialCode, gramsPerTray });
  }
  return recipe;
}

function parseOpeningStock({ openingUnits, openingCostIdr = null }: Partial<PlanningProductInput>) {
  if (!isRecordedUnitCount(openingUnits)) return null;
  if (openingCostIdr !== null && !isCostIdr(openingCostIdr)) return null;
  return { openingUnits, openingCostIdr };
}

/** Returns a product that can be stored, or the reason it is refused. */
function parseProduct(input: Partial<PlanningProductInput>, routeCode?: string): PlanningProductInput | string {
  const identity = parseProductIdentity(input, routeCode);
  if (typeof identity === "string") return identity;
  const { unitsPerTray } = input;
  if (!isIntegerInRange(unitsPerTray, 1, MAX_UNITS_PER_TRAY)) return `Isi jumlah roti per loyang antara 1 dan ${MAX_UNITS_PER_TRAY}.`;
  const opening = parseOpeningStock(input);
  if (!opening) return "Isi stok awal dan biaya per roti dengan bilangan bulat mulai dari 0.";
  const { openingUnits, openingCostIdr } = opening;
  const recipe = parseRecipe(input.recipe);
  if (!recipe) return "Periksa resep. Pilih setiap bahan sekali dan isi takaran minimal 1 g per loyang.";
  if (identity.kind === "Olahan") {
    const stockUnit = processedStockUnit(input.stockUnit);
    if (!stockUnit || recipe.length || openingUnits) return "Pilih satuan stok olahan. Produk olahan tidak memakai resep atau stok awal.";
    return { ...identity, unitsPerTray: 1, recipe, openingUnits, openingCostIdr, stockUnit };
  }
  return { ...identity, unitsPerTray, recipe, openingUnits, openingCostIdr, stockUnit: null };
}

type CatalogDay = { date: string; closed: boolean };

function productValues(bakeryId: string, product: PlanningProductInput) {
  const { code, name, variety, kind, unitsPerTray, photoData, stockUnit } = product;
  return [bakeryId, code, name, kind, variety, unitsPerTray, photoData ?? null, stockUnit];
}

async function insertProduct(client: PoolClient, bakeryId: string, product: PlanningProductInput, currentDay?: CatalogDay) {
  const { code, kind, openingUnits, openingCostIdr } = product;
  const saved = await client.query(
    `INSERT INTO products (bakery_id, code, name, kind, variety, units_per_tray, photo_data, stock_unit)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT DO NOTHING`, productValues(bakeryId, product),
  );
  if (!saved.rowCount) return dayError(409, "Kode produk sudah dipakai.");
  if (kind !== "Olahan" && currentDay && !currentDay.closed) {
    await client.query(
      `INSERT INTO daily_product_results (bakery_id, business_date, product_code, opening_units, morning_units, produced_units, sold_units, unit_cost_idr)
       VALUES ($1, $2, $3, $4, 0, 0, 0, $5)`, [bakeryId, currentDay.date, code, openingUnits, openingUnits ? openingCostIdr : null],
    );
  }
}

async function updateProduct(client: PoolClient, bakeryId: string, product: PlanningProductInput) {
  const saved = await client.query(
    `UPDATE products SET name = $3, kind = $4, variety = $5, units_per_tray = $6, photo_data = COALESCE($7, photo_data), stock_unit = $8
     WHERE bakery_id = $1 AND code = $2 AND (kind = 'Olahan') = ($4 = 'Olahan')
       AND (stock_unit IS NOT DISTINCT FROM $8 OR NOT EXISTS (
         SELECT 1 FROM drying_batches WHERE bakery_id = $1 AND product_code = $2 AND output_unit IS NOT NULL
       ))`, productValues(bakeryId, product),
  );
  if (!saved.rowCount) return dayError(409, "Produk tidak ditemukan atau kategori atau satuan yang sudah dipakai tidak dapat diubah.");
}

function saveProduct(pool: Pool, bakeryId: string, product: PlanningProductInput, creating: boolean) {
  return withBakeryTransaction(pool, bakeryId, async (client) => {
    const { code, recipe, openingUnits } = product;
    const day = await client.query<CatalogDay>(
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
    const failure = creating ? await insertProduct(client, bakeryId, product, currentDay) : await updateProduct(client, bakeryId, product);
    if (failure) return failure;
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
    if (typeof product === "string") return refuse(response, product);
    return sendOperationResult(response, await saveProduct(pool, workspaceId(response), product, true));
  });
  api.put("/catalog/:code", async (request, response) => {
    const product = parseProduct(request.body ?? {}, request.params.code);
    if (typeof product === "string") return refuse(response, product);
    return sendOperationResult(response, await saveProduct(pool, workspaceId(response), product, false));
  });
}
