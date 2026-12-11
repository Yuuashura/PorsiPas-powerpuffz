import type { Pool, PoolClient } from "pg";

export function dayError(status: number, message: string) {
  return { status, message };
}

export async function withLockedDay<T>(
  pool: Pool,
  bakeryId: string,
  businessDate: string,
  write: (client: PoolClient, closed: boolean) => Promise<T>,
) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows } = await client.query<{ closed: boolean }>(
      `SELECT closed_at IS NOT NULL AS closed FROM production_days
       WHERE bakery_id = $1 AND business_date = $2 FOR UPDATE`,
      [bakeryId, businessDate],
    );
    const result = rows.length
      ? await write(client, rows[0].closed)
      : dayError(404, "Hari operasional tidak ditemukan.");
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
