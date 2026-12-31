import type { Pool } from "pg";
import type { DashboardData, PlannedProduct } from "../../shared/dashboard";
import { draftTrays, productionNeed } from "../../shared/planning";
import type { OperationDay } from "../../shared/operations";
import { readProcessedProducts } from "./processed-stock";
import { readForecasts } from "./forecast";
import { readOperationDay } from "./operations";
import { readProductionPlans, withPlans } from "./production";
import { readRecentDays } from "./reports";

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

function plannedBreads(products: ReturnType<typeof withPlans>): PlannedProduct[] {
  return products.flatMap(({ code, name, kind, variety, photoIndex, photoUrl, morningUnits, forecastUnits, unitsPerTray, plan }) => plan ? [{
    code, name, kind, variety, photoIndex, photoUrl, morningUnits, forecastUnits,
    plannedTrays: plan.plannedTrays, plannedUnits: plan.plannedTrays * unitsPerTray,
  }] : []);
}

export async function readDashboard(pool: Pool, bakeryId: string): Promise<DashboardData> {
  const { rows: [bakery] } = await pool.query<{ businessDate: string | null; setup: DashboardData["setup"] }>(
    `SELECT max(d.business_date)::text AS "businessDate",
            jsonb_build_object('trayCapacity', b.daily_tray_capacity,
              'hasMaterials', EXISTS (SELECT 1 FROM materials WHERE bakery_id = b.id),
              'hasRecipes', EXISTS (SELECT 1 FROM recipe_materials WHERE bakery_id = b.id)) AS setup
     FROM bakeries b LEFT JOIN production_days d ON d.bakery_id = b.id
     WHERE b.id = $1 GROUP BY b.id`,
    [bakeryId],
  );
  const date = bakery.businessDate ?? undefined;
  const [day, plans, forecasts, processedProducts, recentDays] = await Promise.all([
    readOperationDay(pool, bakeryId, date),
    readProductionPlans(pool, bakeryId, bakery.businessDate),
    readForecasts(pool, bakeryId, date),
    readProcessedProducts(pool, bakeryId),
    bakery.businessDate ? readRecentDays(pool, bakeryId, bakery.businessDate) : [],
  ]);
  const products = day ? withPlans(day, plans, forecasts) : [];
  return {
    ...bakery,
    products: plannedBreads(products),
    workflow: {
      hasForecast: products.some(({ forecastUnits }) => forecastUnits !== null),
      // A saved plan is a decision, including one of 0 trays.
      needsPlanning: products.some((product) => !product.plan && (productionNeed(product) ?? 0) > 0),
      remainingTrays: products.reduce((total, product) => total + draftTrays(product), 0),
    },
    lastDay: recentDays.at(0) ?? null, processedProducts, ...dailyTotals(day),
  };
}
