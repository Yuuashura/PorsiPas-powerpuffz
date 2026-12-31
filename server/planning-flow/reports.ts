import type { Router } from "express";
import type { Pool } from "pg";
import { totalAllocations } from "../../shared/closing";
import type { DayOutcome, ReportData } from "../../shared/reports";
import { readClosing } from "./closing";
import { carriedOver } from "./operations";
import { workspaceId } from "../session-context";
import { readProcessedBatches, readProcessedExits } from "./processed-stock";

const comparedDays = 7;

/** The latest closed days up to `date`, newest first. */
export async function readRecentDays(pool: Pool, bakeryId: string, date: string) {
  const { rows } = await pool.query<DayOutcome>(
    `SELECT r.business_date::text AS "businessDate", sum(r.sold_units)::int AS "soldUnits",
            sum(r.sold_units + COALESCE(r.unmet_units, 0))::int AS "demandUnits",
            bool_or(r.stockout_at IS NOT NULL AND r.unmet_units IS NULL) AS incomplete,
            sum(r.stored_units + r.processed_units + r.redirected_units + r.discarded_units)::int AS "surplusUnits",
            sum(r.discarded_units + CASE WHEN ${carriedOver} THEN r.opening_units - r.morning_units ELSE 0 END)::int AS "wasteUnits"
     FROM daily_product_results r JOIN production_days d USING (bakery_id, business_date)
     WHERE r.bakery_id = $1 AND r.business_date <= $2 AND d.closed_at IS NOT NULL
     GROUP BY r.business_date ORDER BY r.business_date DESC LIMIT ${comparedDays}`, [bakeryId, date],
  );
  return rows;
}

async function readFailedBatchCost(pool: Pool, bakeryId: string, date: string) {
  const { rows: [{ costIdr }] } = await pool.query<{ costIdr: number }>(
    `SELECT COALESCE(sum(material_cost_idr), 0)::float8 AS "costIdr" FROM production_stages
     WHERE bakery_id = $1 AND business_date = $2 AND units = 0`, [bakeryId, date],
  );
  return costIdr;
}

async function readReport(pool: Pool, bakeryId: string, date?: string): Promise<ReportData> {
  const { rows } = await pool.query<{ date: string }>(
    `SELECT business_date::text AS date FROM production_days d
     WHERE bakery_id = $1 AND EXISTS (
       SELECT 1 FROM daily_product_results r WHERE (r.bakery_id, r.business_date) = (d.bakery_id, d.business_date)
     ) ORDER BY business_date DESC LIMIT 120`, [bakeryId],
  );
  const dates = rows.map((item) => item.date);
  const selected = date ?? dates[0];
  if (!selected) return { dates, report: null };
  const day = await readClosing(pool, bakeryId, selected);
  if (!day) return { dates, report: null };

  const [plans, processedBatches, processedExits, recentDays, failedBatchCostIdr] = await Promise.all([
    pool.query<{ code: string; units: number }>(
      `SELECT r.product_code AS code, r.planned_trays * COALESCE(r.units_per_tray, p.units_per_tray) AS units
       FROM production_plan r JOIN products p ON (p.bakery_id, p.code) = (r.bakery_id, r.product_code)
       WHERE r.bakery_id = $1 AND r.business_date = $2`, [bakeryId, selected],
    ),
    readProcessedBatches(pool, bakeryId, selected),
    readProcessedExits(pool, bakeryId, selected),
    readRecentDays(pool, bakeryId, selected),
    readFailedBatchCost(pool, bakeryId, selected),
  ]);
  const planned = Object.fromEntries(plans.rows.map(({ code, units }) => [code, units]));
  return { dates, report: { day, planned, outcomes: totalAllocations(day.items), processedBatches, processedExits, recentDays, failedBatchCostIdr } };
}

export function mountReports(api: Router, pool: Pool) {
  api.get("/reports", async (_request, response) => {
    response.json(await readReport(pool, workspaceId(response)));
  });
  api.get("/reports/:date", async (request, response) => {
    response.json(await readReport(pool, workspaceId(response), request.params.date));
  });
}
