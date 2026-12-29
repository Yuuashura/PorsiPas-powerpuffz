import type { Pool, PoolClient } from "pg";
import { withBakeryTransaction } from "../database";

export function dayError(status: number, message: string) {
  return { status, message };
}

/** One product of one bakery on one day, which is what most stock changes are about. */
export type ProductDay = { bakeryId: string; date: string; code: string };

/** SQL for the date in $2, or the newest day of the bakery in $1. */
export const requestedDay = "COALESCE($2::date, (SELECT max(business_date) FROM production_days WHERE bakery_id = $1))";

/** SQL for the day the bakery was open before `day`. A shop does not open every day. */
export const dayBefore = (bakery: string, day: string) =>
  `(SELECT max(business_date) FROM production_days WHERE bakery_id = ${bakery} AND business_date < ${day})`;

export const dayClosed = () => dayError(409, "Hari sudah ditutup.");

export async function withLockedDay<T>(
  pool: Pool,
  bakeryId: string,
  businessDate: string,
  write: (client: PoolClient, closed: boolean) => Promise<T>,
) {
  return withBakeryTransaction(pool, bakeryId, async (client) => {
    const { rows } = await client.query<{ closed: boolean }>(
      `SELECT closed_at IS NOT NULL AS closed FROM production_days
       WHERE bakery_id = $1 AND business_date = $2 FOR UPDATE`,
      [bakeryId, businessDate],
    );
    return rows.length
      ? write(client, rows[0].closed)
      : dayError(404, "Hari operasional tidak ditemukan.");
  });
}

/** Refuses the change once the day is closed. */
export function withOpenDay<T>(pool: Pool, bakeryId: string, businessDate: string, write: (client: PoolClient) => Promise<T>) {
  return withLockedDay(pool, bakeryId, businessDate, async (client, closed) => closed ? dayClosed() : write(client));
}
