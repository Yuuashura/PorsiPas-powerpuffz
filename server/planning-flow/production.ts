import type { Pool } from "pg";
import type { DashboardData, PlannedProduct } from "../../shared/contracts";
import { productionNeed } from "../../shared/planning";
import type { OperationDay } from "../../shared/operations";
import { remainingPlanTrays } from "../../shared/production";
import { readProcessedProducts } from "./processed-stock";
import { readForecasts } from "./forecast";
import { readOperationDay } from "./operations";
import { readProductionPlans } from "./production-stages";

function dailyTotals(day: OperationDay | null) {
  const products = day?.products ?? [];
  return {
    closed: day?.closed ?? false,
    morningUnits: products.reduce((total, product) => total + product.morningUnits, 0),
    soldUnits: products.reduce((total, product) => total + product.soldUnits, 0),
    availableUnits: products.reduce((total, product) => total + product.availableUnits, 0),
    morningConfirmed: products.length > 0 && products.every(product => product.morningConfirmed),
  };
}

export async function readDashboard(pool: Pool, bakeryId: string): Promise<DashboardData> {
  const bakery = await pool.query<{ bakeryName: string; businessDate: string | null; setup: DashboardData["setup"] }>(
    `SELECT b.name AS "bakeryName", max(d.business_date)::text AS "businessDate",
            jsonb_build_object('trayCapacity', b.daily_tray_capacity,
              'hasMaterials', EXISTS (SELECT 1 FROM materials WHERE bakery_id = b.id),
              'hasRecipes', EXISTS (SELECT 1 FROM recipe_materials WHERE bakery_id = b.id)) AS setup
     FROM bakeries b LEFT JOIN production_days d ON d.bakery_id = b.id
     WHERE b.id = $1 GROUP BY b.id`,
    [bakeryId],
  );
  const workspace = bakery.rows[0] ?? {
    bakeryName: "PorsiPas", businessDate: null, setup: { trayCapacity: null, hasMaterials: false, hasRecipes: false },
  };
  const [plan, processedProducts, day, forecast, productionPlans] = await Promise.all([
    pool.query<Omit<PlannedProduct, "forecastUnits">>(
      `SELECT p.code, p.name, p.kind, p.variety, p.photo_index AS "photoIndex", p.photo_data AS "photoData",
              COALESCE(a.morning_units, 0) AS "morningUnits",
              r.planned_trays AS "plannedTrays",
              r.planned_trays * COALESCE(r.units_per_tray, p.units_per_tray) AS "plannedUnits"
       FROM production_plan r
       JOIN products p ON (p.bakery_id, p.code) = (r.bakery_id, r.product_code)
       LEFT JOIN daily_product_results a
         ON (a.bakery_id, a.business_date, a.product_code) = (r.bakery_id, r.business_date, r.product_code)
       WHERE r.bakery_id = $1 AND r.business_date = $2
       ORDER BY p.photo_index, p.name`,
      [bakeryId, workspace.businessDate],
    ),
    readProcessedProducts(pool, bakeryId),
    workspace.businessDate ? readOperationDay(pool, bakeryId, workspace.businessDate) : null,
    workspace.businessDate ? readForecasts(pool, bakeryId, workspace.businessDate) : null,
    workspace.businessDate ? readProductionPlans(pool, bakeryId, workspace.businessDate) : [],
  ]);

  const products = day?.products ?? [];
  const forecastsByCode = new Map(forecast?.products.map(({ code, estimateUnits }) => [code, estimateUnits]));
  const plannedCodes = new Set(productionPlans.map(({ productCode }) => productCode));
  return {
    ...workspace, products: plan.rows.map((product) => ({
      ...product,
      forecastUnits: forecastsByCode.get(product.code) ?? null,
    })),
    workflow: {
      hasForecast: (forecast?.products ?? []).some(({ estimateUnits }) => estimateUnits !== null),
      needsPlanning: products.some((product) => {
        // A saved plan is a decision, including one of 0 trays.
        if (plannedCodes.has(product.code)) return false;
        return (productionNeed({ ...product, forecastUnits: forecastsByCode.get(product.code) ?? null }) ?? 0) > 0;
      }),
      remainingTrays: productionPlans.reduce((total, item) => total + (item.closed ? 0 : remainingPlanTrays(item)), 0),
    },
    processedProducts, ...dailyTotals(day),
  };
}
