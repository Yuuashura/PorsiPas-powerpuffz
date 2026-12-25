import type { Router } from "express";
import type { Pool } from "pg";
import { type Allocation } from "../../shared/closing";
import type { ReportData } from "../../shared/reports";
import { readClosing } from "./closing";
import { workspaceId } from "../workspace";
import { readProcessedBatches, readProcessedExits } from "./olahan";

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

  const [plans, processedBatches, processedExits] = await Promise.all([
    pool.query<{ code: string; units: number }>(
      `SELECT r.product_code AS code, r.planned_trays * COALESCE(r.units_per_tray, p.units_per_tray) AS units
       FROM production_plan r JOIN products p ON (p.bakery_id, p.code) = (r.bakery_id, r.product_code)
       WHERE r.bakery_id = $1 AND r.business_date = $2`, [bakeryId, selected],
    ),
    readProcessedBatches(pool, bakeryId, selected),
    readProcessedExits(pool, bakeryId, selected),
  ]);
  const outcomes: Allocation = { stored: 0, processed: 0, redirected: 0, discarded: 0 };
  for (const { allocation } of day.items) {
    if (!allocation) continue;
    outcomes.stored += allocation.stored;
    outcomes.processed += allocation.processed;
    outcomes.redirected += allocation.redirected;
    outcomes.discarded += allocation.discarded;
  }
  return {
    dates, report: { day, planned: Object.fromEntries(plans.rows.map(({ code, units }) => [code, units])),
      outcomes, wasteCostIdr: day.closed ? day.wasteCostIdr ?? null : null, processedBatches, processedExits },
  };
}

export function mountReports(api: Router, pool: Pool) {
  api.get("/reports", async (_request, response) => {
    response.json(await readReport(pool, workspaceId(response)));
  });
  api.get("/reports/:date", async (request, response) => {
    response.json(await readReport(pool, workspaceId(response), request.params.date));
  });
}
