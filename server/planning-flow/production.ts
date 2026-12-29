import type { Pool, PoolClient } from "pg";
import { MAX_POSTGRES_INTEGER } from "../../shared/counts";
import type { ForecastDay } from "../../shared/forecast";
import type { OperationDay } from "../../shared/operations";
import {
  assessStageUsage, costPerBreadIdr, remainingPlanTrays,
  type ProductionStage, type ProductionDay, type ProductionPlan, type RecipeMaterial,
} from "../../shared/production";
import { dayClosed, dayError, withLockedDay, withOpenDay } from "./day-transaction";
import { ensureLegacyLot, readBreadLots } from "./bread-stock";
import { readForecasts } from "./forecast";
import { readOperationDay } from "./operations";

export async function readProductionPlans(database: Pool | PoolClient, bakeryId: string, date: string | null) {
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

/** Adds to every product of a day what was forecast and planned for it. */
export function withPlans(day: OperationDay, plans: ProductionPlan[], forecasts: ForecastDay | null) {
  return day.products.map((product) => ({
    ...product,
    forecastUnits: forecasts?.products.find(({ code }) => code === product.code)?.estimateUnits ?? null,
    plan: plans.find(({ productCode }) => productCode === product.code) ?? null,
  }));
}

const recipeSelection = `SELECT m.code, m.name, m.stock_grams AS "stockGrams",
          m.cost_per_kg_idr AS "costPerKgIdr", r.grams_per_tray AS "gramsPerTray",
          r.product_code AS "productCode"
   FROM recipe_materials r JOIN materials m ON (r.bakery_id, r.material_code) = (m.bakery_id, m.code)
   WHERE r.bakery_id = $1`;

export async function readProduction(database: Pool | PoolClient, bakeryId: string, date?: string): Promise<ProductionDay | null> {
  const day = await readOperationDay(database, bakeryId, date);
  if (!day) return null;
  const plans = await readProductionPlans(database, bakeryId, day.businessDate);
  const recipes = await database.query<RecipeMaterial & { productCode: string }>(
    `${recipeSelection} ORDER BY m.code`, [bakeryId],
  );
  const history = await database.query<ProductionDay["stages"][number]>(
    `SELECT id, product_code AS "productCode", trays, units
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
    products: withPlans(day, plans, forecasts).map((product) => ({
      ...product, materials: recipes.rows.filter((recipe) => recipe.productCode === product.code),
    })),
    stages: history.rows,
  };
}

const saved = { status: 200 };

export function closeProductionPlan(pool: Pool, bakeryId: string, date: string, code: string) {
  return withOpenDay(pool, bakeryId, date, async (client) => {
    const result = await client.query(
      `UPDATE production_plan SET closed_at = COALESCE(closed_at, now())
       WHERE bakery_id = $1 AND business_date = $2 AND product_code = $3`,
      [bakeryId, date, code],
    );
    return result.rowCount ? saved : dayError(404, "Rencana produksi tidak ditemukan.");
  });
}

type MaterialSnapshot = { code: string; name: string; grams: number };

async function findSavedStage(client: PoolClient, bakeryId: string, date: string, id: string) {
  const { rows } = await client.query<Omit<ProductionStage, "usage"> & { materials: MaterialSnapshot[] }>(
    `SELECT id, product_code AS "productCode", trays, units, material_usage AS materials
     FROM production_stages WHERE bakery_id = $1 AND business_date = $2 AND id = $3`,
    [bakeryId, date, id],
  );
  return rows[0];
}

type ConfirmedStage = { stage: ProductionStage; materials: RecipeMaterial[]; materialCostIdr: number };

async function storeStage(client: PoolClient, bakeryId: string, date: string, { stage, materials, materialCostIdr }: ConfirmedStage) {
  const snapshot = materials.map(({ code, name, costPerKgIdr, stockGrams }) =>
    ({ code, name, costPerKgIdr, beforeGrams: stockGrams, grams: stage.usage[code] }));
  const unitCostIdr = costPerBreadIdr(materialCostIdr, stage.units);
  if (stage.units > 0) {
    const lots = await readBreadLots(client, bakeryId, date, stage.productCode);
    await ensureLegacyLot(client, { bakeryId, date, code: stage.productCode }, lots);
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

function matchesStage(previous: Awaited<ReturnType<typeof findSavedStage>>, stage: ProductionStage) {
  return previous.productCode === stage.productCode && previous.trays === stage.trays
    && previous.units === stage.units && previous.materials.length === Object.keys(stage.usage).length
    && previous.materials.every(({ code, grams }) => stage.usage[code] === grams);
}

async function validateStageCapacity(client: PoolClient, bakeryId: string, date: string, stage: ProductionStage) {
  const day = await readOperationDay(client, bakeryId, date);
  const product = day?.products.find(({ code }) => code === stage.productCode);
  const plans = await readProductionPlans(client, bakeryId, date);
  const plan = plans.find(({ productCode }) => productCode === stage.productCode);
  if (!product || !plan) return dayError(404, "Rencana produksi tidak ditemukan.");
  if (!product.morningConfirmed) return dayError(409, "Konfirmasi stok pagi sebelum mencatat produksi.");
  const remainingTrays = remainingPlanTrays(plan);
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
}

export function confirmProductionStage(pool: Pool, bakeryId: string, date: string, stage: ProductionStage) {
  return withLockedDay(pool, bakeryId, date, async (client, closed) => {
    const previous = await findSavedStage(client, bakeryId, date, stage.id);
    if (previous) {
      return matchesStage(previous, stage) ? saved : dayError(409, "Tahap ini sudah dikonfirmasi dengan data berbeda. Muat ulang untuk melihat hasilnya.");
    }
    if (closed) return dayClosed();

    const failure = await validateStageCapacity(client, bakeryId, date, stage);
    if (failure) return failure;

    const { rows: materials } = await client.query<RecipeMaterial>(
      `${recipeSelection} AND r.product_code = $2 ORDER BY m.code FOR UPDATE OF m`,
      [bakeryId, stage.productCode],
    );
    const { complete, shortages, costIdr } = assessStageUsage(materials, stage.usage);
    if (!complete) return dayError(400, "Isi pemakaian aktual untuk semua bahan resep.");
    const [shortage] = shortages;
    if (shortage) return dayError(409, `Stok ${shortage.name} kurang ${shortage.missingGrams} g.`);
    if (costIdr === null) return dayError(409, "Lengkapi harga bahan di persediaan sebelum mengonfirmasi produksi.");
    if ((costPerBreadIdr(costIdr, stage.units) ?? 0) > MAX_POSTGRES_INTEGER) {
      return dayError(400, "Biaya bahan per roti melebihi batas pencatatan. Periksa harga bahan, gram, dan jumlah roti jadi.");
    }
    await storeStage(client, bakeryId, date, { stage, materials, materialCostIdr: costIdr });
    return saved;
  });
}
