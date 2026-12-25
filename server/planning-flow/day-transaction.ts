import type { Pool, PoolClient } from "pg";
import { withBakeryTransaction } from "../database";

export function dayError(status: number, message: string) {
  return { status, message };
}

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
