import type { Request, Router } from "express";
import type { Pool, PoolClient } from "pg";
import { ACTIVITY_PAGE, isActivityKind, MAX_ACTIVITIES, type Activity, type ActivityChange, type ActivityKind } from "../../shared/activity";
import { isIntegerInRange } from "../../shared/counts";
import { workspaceId } from "../access/sessions";
import { refuse } from "../http";
import { describeDevice } from "./device";

export type ActivityEntry = { kind: ActivityKind; summary: string; changes?: ActivityChange[]; operationId?: string };

/** A repeated submission carries the same operation id, so it is written once. The admin is not a visitor of the bakery, so admin changes come without a request. */
export async function recordActivity(
  database: Pool | PoolClient, request: Request | null, bakeryId: string, { kind, summary, changes = [], operationId }: ActivityEntry,
) {
  const visitor = request?.ip?.replace(/^::ffff:/, "") ?? null;
  const device = request ? describeDevice(request.get("User-Agent")) : "Admin PorsiPas";
  await database.query(
    `INSERT INTO account_activity (bakery_id, kind, summary, changes, visitor, device, operation_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`,
    [bakeryId, kind, summary, JSON.stringify(changes), visitor, device, operationId?.toLowerCase() ?? null],
  );
}

/** The history must never undo or block the work it describes, so a failed entry only reaches the server log. */
export function recordQuietly(pool: Pool, request: Request | null, bakeryId: string, entry: ActivityEntry) {
  return recordActivity(pool, request, bakeryId, entry).catch((error) => console.error("PorsiPas riwayat:", error));
}

export function mountActivityLog(api: Router, pool: Pool) {
  api.get("/activity", async (request, response) => {
    const { kind, limit = String(ACTIVITY_PAGE) } = request.query;
    const amount = Number(limit);
    if (kind !== undefined && !isActivityKind(kind)) return refuse(response, "Pilih jenis riwayat yang tersedia.");
    if (!isIntegerInRange(amount, 1, MAX_ACTIVITIES)) return refuse(response, `Riwayat menampilkan paling banyak ${MAX_ACTIVITIES} catatan.`);
    const { rows } = await pool.query<Activity>(
      `SELECT id::text, kind, summary, changes, visitor, device, occurred_at AS "occurredAt" FROM account_activity
       WHERE bakery_id = $1 AND ($2::text IS NULL OR kind = $2) ORDER BY id DESC LIMIT $3`,
      [workspaceId(response), kind ?? null, amount],
    );
    return response.json(rows);
  });
}
