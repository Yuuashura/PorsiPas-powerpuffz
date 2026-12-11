import type { Pool } from "pg";
import type { DashboardData, PlannedProduct } from "../shared/contracts";
import { readDryStock } from "./drying";

export async function readDashboard(pool: Pool, bakeryId: string): Promise<DashboardData> {
  const [bakery, plan, dryStockPieces] = await Promise.all([
    pool.query<{ bakeryName: string; businessDate: string | null }>(
      `SELECT b.name AS "bakeryName", max(d.business_date)::text AS "businessDate"
       FROM bakeries b LEFT JOIN production_days d ON d.bakery_id = b.id
       WHERE b.id = $1 GROUP BY b.id`,
      [bakeryId],
    ),
    pool.query<PlannedProduct>(
      `SELECT p.code, p.name, p.kind, p.variety, p.photo_index AS "photoIndex",
              r.forecast_units AS "forecastUnits", r.morning_units AS "morningUnits",
              r.planned_trays AS "plannedTrays",
              r.planned_trays * p.units_per_tray AS "plannedUnits"
       FROM production_plan r
       JOIN products p ON (p.bakery_id, p.code) = (r.bakery_id, r.product_code)
       WHERE r.bakery_id = $1
         AND r.business_date = (SELECT max(business_date) FROM production_days WHERE bakery_id = $1)
       ORDER BY p.photo_index, p.name`,
      [bakeryId],
    ),
    readDryStock(pool, bakeryId),
  ]);

  const workspace = bakery.rows[0] ?? { bakeryName: "PorsiPas", businessDate: null };
  return { ...workspace, products: plan.rows, dryStockPieces };
}
