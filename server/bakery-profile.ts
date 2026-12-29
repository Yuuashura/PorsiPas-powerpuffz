import type { Router } from "express";
import type { Pool } from "pg";
import { isIntegerInRange } from "../shared/counts";
import { bakeryNameProblem, isClockTime, openingHoursProblem } from "../shared/field-rules";
import { bakeryTimezones, MAX_DAILY_TRAYS, type BakeryProfile } from "../shared/workspace";
import { operationMode, workspaceId } from "./access/sessions";
import { refuse } from "./http";

export function bakeryName(value: unknown) {
  return typeof value === "string" && !bakeryNameProblem(value) ? value.trim() : null;
}

/** Returns a profile that can be stored, or the reason it is refused. */
function parseProfile(input: Partial<BakeryProfile>, planning: boolean): BakeryProfile | string {
  const name = bakeryName(input.name);
  if (!name) return bakeryNameProblem(input.name);
  const timezone = bakeryTimezones.find(zone => zone.id === input.timezone);
  if (!timezone) return "Pilih zona waktu bakery.";
  const { openingTime, closingTime, trayCapacity = null } = input;
  if (!isClockTime(openingTime) || !isClockTime(closingTime) || openingTime >= closingTime) {
    return openingHoursProblem(openingTime, closingTime);
  }
  // Only the planning mode uses the oven limit, and saving it empty would silently remove that limit.
  if (planning && !isIntegerInRange(trayCapacity, 1, MAX_DAILY_TRAYS)) {
    return `Isi kapasitas oven dengan bilangan bulat 1 sampai ${MAX_DAILY_TRAYS.toLocaleString("id-ID")} loyang.`;
  }
  return { name, timezone: timezone.id, openingTime, closingTime, trayCapacity: planning ? trayCapacity : null };
}

export function mountBakeryProfile(api: Router, pool: Pool) {
  api.get("/profile", async (_request, response) => {
    const { rows } = await pool.query<BakeryProfile>(
      `SELECT name, timezone, daily_tray_capacity AS "trayCapacity",
              left(opens_at::text, 5) AS "openingTime", left(closes_at::text, 5) AS "closingTime"
       FROM bakeries WHERE id = $1`, [workspaceId(response)],
    );
    response.json(rows[0]);
  });
  api.put("/profile", async (request, response) => {
    const profile = parseProfile(request.body ?? {}, operationMode(response) === "planning");
    if (typeof profile === "string") return refuse(response, profile);
    await pool.query(
      `UPDATE bakeries SET name = $2, timezone = $3, opens_at = $4, closes_at = $5,
         daily_tray_capacity = CASE WHEN operation_mode = 'planning' THEN $6 ELSE daily_tray_capacity END
       WHERE id = $1`,
      [workspaceId(response), profile.name, profile.timezone, profile.openingTime, profile.closingTime, profile.trayCapacity],
    );
    return response.json(profile);
  });
}
