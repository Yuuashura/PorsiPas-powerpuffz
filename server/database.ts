import { Pool, type PoolClient } from "pg";

export function connectDatabase() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Isi DATABASE_URL di .env sebelum menjalankan PorsiPas.");
  }

  return new Pool({ connectionString, connectionTimeoutMillis: 3000 });
}

export async function withTransaction<T>(pool: Pool, run: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await run(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export function withBakeryTransaction<T>(pool: Pool, bakeryId: string, run: (client: PoolClient) => Promise<T>) {
  return withTransaction(pool, async (client) => {
    await client.query("SELECT 1 FROM bakeries WHERE id = $1 FOR NO KEY UPDATE", [bakeryId]);
    return run(client);
  });
}
