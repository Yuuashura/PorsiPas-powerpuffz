import type { Pool, PoolClient } from "pg";
import {
  estimateStageCost, productionBalance,
  type MaterialAmounts, type ProductionDay, type ProductionPlan, type RecipeMaterial,
} from "../shared/production";
import { dayError, withLockedDay } from "./day-transaction";
import { ensureLegacyLot, readBreadLots } from "./bread-stock";
import { readForecasts } from "./forecast";
import { readOperationDay } from "./operations";

async function readPlans(database: Pool | PoolClient, bakeryId: string, date: string) {
  const { rows } = await database.query<ProductionPlan>(
    `SELECT plan.product_code AS "productCode", plan.planned_trays AS "plannedTrays",
            plan.closed_at IS NOT NULL AS closed,
            CEIL(GREATEST(0, r.produced_units - COALESCE(stages.units, 0))::numeric / COALESCE(plan.units_per_tray, p.units_per_tray))::int
              + COALESCE(stages.trays, 0)::int AS "usedTrays"
     FROM production_plan plan
     JOIN daily_product_results r USING (bakery_id, business_date, product_code)
     JOIN products p ON (p.bakery_id, p.code) = (plan.bakery_id, plan.product_code)
     LEFT JOIN LATERAL (
       SELECT sum(trays) AS trays, sum(units) AS units
       FROM production_stages s
       WHERE (s.bakery_id, s.business_date, s.product_code) = (plan.bakery_id, plan.business_date, plan.product_code)
     ) stages ON true
     WHERE plan.bakery_id = $1 AND plan.business_date = $2`,
    [bakeryId, date],
  );
  return rows;
}

const recipeSelection = `SELECT m.code, m.name, m.stock_grams AS "stockGrams",
          m.cost_per_kg_idr AS "costPerKgIdr", r.grams_per_tray AS "gramsPerTray",
          r.product_code AS "productCode"
   FROM recipe_materials r JOIN materials m ON (r.bakery_id, r.material_code) = (m.bakery_id, m.code)
   WHERE r.bakery_id = $1`;

export async function readProduction(database: Pool | PoolClient, bakeryId: string, date?: string): Promise<ProductionDay | null> {
  const day = await readOperationDay(database, bakeryId, date);
  if (!day) return null;
  const plans = await readPlans(database, bakeryId, day.businessDate);
  const recipes = await database.query<RecipeMaterial & { productCode: string }>(
    `${recipeSelection} ORDER BY m.code`, [bakeryId],
  );
  const history = await database.query<ProductionDay["stages"][number]>(
    `SELECT id, product_code AS "productCode", trays, units, confirmed_at AS "confirmedAt"
     FROM production_stages WHERE bakery_id = $1 AND business_date = $2
     ORDER BY confirmed_at DESC, id`,
    [bakeryId, day.businessDate],
  );
  const forecasts = await readForecasts(database, bakeryId, day.businessDate);
  const capacity = await database.query<{ daily_tray_capacity: number | null }>(
    "SELECT daily_tray_capacity FROM bakeries WHERE id = $1", [bakeryId],
  );
  return {
    ...day,
    trayCapacity: capacity.rows[0]?.daily_tray_capacity ?? null,
    products: day.products.map((product) => ({
      ...product,
      forecastUnits: forecasts?.products.find(({ code }) => code === product.code)?.estimateUnits ?? null,
      plan: plans.find((plan) => plan.productCode === product.code) ?? null,
      materials: recipes.rows.filter((recipe) => recipe.productCode === product.code),
    })),
    stages: history.rows,
  };
}

const saved = { status: 200 };
const dayClosed = () => dayError(409, "Hari sudah ditutup.");

export function createProductionPlan(pool: Pool, bakeryId: string, date: string, code: string, trays: number) {
  return withLockedDay(pool, bakeryId, date, async (client, closed) => {
    if (closed) return dayClosed();
    const day = await readOperationDay(client, bakeryId, date);
    const product = day?.products.find((product) => product.code === code);
    if (!product) return dayError(404, "Produk tidak ditemukan pada hari ini.");
    if (!product.morningConfirmed) return dayError(409, "Konfirmasi stok pagi sebelum membuat rencana.");
    const existing = (await readPlans(client, bakeryId, date)).find((plan) => plan.productCode === code);
    if (existing) return existing.plannedTrays === trays && !existing.closed
      ? saved : dayError(409, "Produk sudah memiliki rencana produksi.");
    await client.query(
      `INSERT INTO production_plan (bakery_id, business_date, product_code, morning_units, planned_trays, units_per_tray)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [bakeryId, date, code, product.morningUnits, trays, product.unitsPerTray],
    );
    return saved;
  });
}

export function closeProductionPlan(pool: Pool, bakeryId: string, date: string, code: string) {
  return withLockedDay(pool, bakeryId, date, async (client, closed) => {
    if (closed) return dayClosed();
    const result = await client.query(
      `UPDATE production_plan SET closed_at = COALESCE(closed_at, now())
       WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3`,
      [bakeryId, date, code],
    );
    return result.rowCount ? saved : dayError(404, "Rencana produksi tidak ditemukan.");
  });
}

export type ProductionStage = { id: string; productCode: string; trays: number; units: number; usage: MaterialAmounts };
type MaterialSnapshot = { code: string; name: string; grams: number; costPerKgIdr: number };

async function findSavedStage(client: PoolClient, bakeryId: string, date: string, id: string) {
  const { rows } = await client.query<Omit<ProductionStage, "usage"> & { materials: MaterialSnapshot[] }>(
    `SELECT id, product_code AS "productCode", trays, units, material_usage AS materials
     FROM production_stages WHERE bakery_id = $1 AND business_date = $2 AND id = $3`,
    [bakeryId, date, id],
  );
  return rows[0];
}

async function storeStage(
  client: PoolClient, bakeryId: string, date: string, stage: ProductionStage, materials: RecipeMaterial[],
) {
  const snapshot = materials.map(({ code, name, costPerKgIdr }) =>
    ({ code, name, costPerKgIdr, grams: stage.usage[code] }));
  const materialCostIdr = estimateStageCost(materials, stage.usage);
  const unitCostIdr = stage.units > 0 ? Math.round(materialCostIdr / stage.units) : null;
  if (stage.units > 0) {
    const lots = await readBreadLots(client, bakeryId, date, stage.productCode);
    await ensureLegacyLot(client, bakeryId, date, stage.productCode, lots);
    await client.query(
      `INSERT INTO bread_lots (bakery_id, business_date, product_code, id, origin_date, origin_at, source, available_units, unit_cost_idr)
       VALUES ($1, $2, $3, $4, $2, clock_timestamp(), 'production', $5, $6)`,
      [bakeryId, date, stage.productCode, stage.id, stage.units, unitCostIdr],
    );
  }
  await client.query(
    `INSERT INTO production_stages (bakery_id, business_date, id, product_code, trays, units, material_cost_idr, material_usage)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [bakeryId, date, stage.id, stage.productCode, stage.trays, stage.units, materialCostIdr, JSON.stringify(snapshot)],
  );
  for (const { code, grams } of snapshot) {
    await client.query(
      "UPDATE materials SET stock_grams = stock_grams - $3 WHERE bakery_id = $1 AND code = $2",
      [bakeryId, code, grams],
    );
  }
  await client.query(
    `UPDATE daily_product_results SET produced_units = produced_units + $4,
       unit_cost_idr = CASE
         WHEN $4 = 0 THEN unit_cost_idr
         WHEN remaining_units = 0 OR unit_cost_idr = $5 THEN $5
         ELSE NULL
       END
     WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3`,
    [bakeryId, date, stage.productCode, stage.units, unitCostIdr],
  );
}

export function confirmProductionStage(pool: Pool, bakeryId: string, date: string, stage: ProductionStage) {
  return withLockedDay(pool, bakeryId, date, async (client, closed) => {
    const previous = await findSavedStage(client, bakeryId, date, stage.id);
    if (previous) {
      const same = previous.productCode === stage.productCode && previous.trays === stage.trays
        && previous.units === stage.units && previous.materials.length === Object.keys(stage.usage).length
        && previous.materials.every(({ code, grams }) => stage.usage[code] === grams);
      return same ? saved : dayError(409, "Tahap ini sudah dikonfirmasi dengan data berbeda. Muat ulang untuk melihat hasilnya.");
    }
    if (closed) return dayClosed();

    const day = await readOperationDay(client, bakeryId, date);
    const product = day?.products.find(({ code }) => code === stage.productCode);
    const plans = await readPlans(client, bakeryId, date);
    const plan = plans.find(({ productCode }) => productCode === stage.productCode);
    if (!product || !plan) return dayError(404, "Rencana produksi tidak ditemukan.");
    if (!product.morningConfirmed) return dayError(409, "Konfirmasi stok pagi sebelum mencatat produksi.");
    const { remainingTrays } = productionBalance(plan, product.unitsPerTray, product.producedUnits);
    if (plan.closed || stage.trays > remainingTrays) {
      return dayError(409, "Loyang tahap ini melebihi sisa rencana atau rencana sudah ditutup.");
    }
    const { rows: capacity } = await client.query<{ daily_tray_capacity: number | null }>(
      "SELECT daily_tray_capacity FROM bakeries WHERE id = $1", [bakeryId],
    );
    const usedTrays = plans.reduce((total, item) => total + item.usedTrays, 0);
    if (capacity[0].daily_tray_capacity !== null && usedTrays + stage.trays > capacity[0].daily_tray_capacity) {
      return dayError(409, "Jumlah loyang melebihi kapasitas oven harian.");
    }
    if (stage.units > stage.trays * product.unitsPerTray) {
      return dayError(400, "Jumlah roti jadi melebihi kapasitas loyang tahap ini.");
    }

    const { rows: materials } = await client.query<RecipeMaterial>(
      `${recipeSelection} AND r.product_code = $2 ORDER BY m.code FOR UPDATE OF m`,
      [bakeryId, stage.productCode],
    );
    const complete = materials.length > 0 && materials.length === Object.keys(stage.usage).length
      && materials.every(({ code }) => Object.hasOwn(stage.usage, code))
      && Object.values(stage.usage).some((grams) => grams > 0);
    if (!complete) return dayError(400, "Isi pemakaian aktual untuk semua bahan resep.");
    const shortage = materials.find(({ code, stockGrams }) => stage.usage[code] > stockGrams);
    if (shortage) return dayError(409, `Stok ${shortage.name} kurang ${stage.usage[shortage.code] - shortage.stockGrams} g.`);

    await storeStage(client, bakeryId, date, stage, materials);
    return saved;
  });
}
