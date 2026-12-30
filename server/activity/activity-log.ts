import type { Request, Router } from "express";
import type { Pool, PoolClient } from "pg";
import { isActivityKind, type Activity, type ActivityChange, type ActivityKind } from "../../shared/activity";
import { workspaceId } from "../session-context";
import { refuse } from "../http";
import { sendPage } from "../paging";
import { describeDevice } from "./device";

type ActivityEntry = { kind: ActivityKind; summary: string; changes?: ActivityChange[]; operationId?: string };

/** A repeated submission carries the same operation id, so it is written once. The admin is not a visitor of the bakery, so admin changes come without a request. */
async function recordActivity(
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
    const { kind, from, to } = request.query;
    if (kind !== undefined && !isActivityKind(kind)) return refuse(response, "Pilih jenis riwayat yang tersedia.");
    const validDate = (value: unknown) => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
    if (from !== undefined && !validDate(from)) return refuse(response, "Pilih tanggal awal yang valid.");
    if (to !== undefined && !validDate(to)) return refuse(response, "Pilih tanggal akhir yang valid.");
    if (typeof from === "string" && typeof to === "string" && from > to) return refuse(response, "Tanggal awal harus sebelum atau sama dengan tanggal akhir.");
    return sendPage<Activity>(request, response, pool, {
      text: `SELECT id::text, kind, summary, changes, visitor, device, occurred_at AS "occurredAt" FROM account_activity
             WHERE bakery_id = $1 AND ($2::text IS NULL OR kind = $2)
               AND ($3::date IS NULL OR occurred_at >= $3::date)
               AND ($4::date IS NULL OR occurred_at < $4::date + INTERVAL '1 day')
             ORDER BY account_activity.id DESC`,
      values: [workspaceId(response), kind ?? null, from ?? null, to ?? null],
    });
  });
}
