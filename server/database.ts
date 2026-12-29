import { Pool, type PoolClient } from "pg";

/** Supabase also accepts unencrypted connections, so this asks for encryption when the address does not choose. */
export function needsEncryption(connectionString: string) {
  const { hostname, searchParams } = new URL(connectionString);
  return /\.supabase\.(co|com)$/.test(hostname) && !searchParams.has("sslmode");
}

export function connectDatabase() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Isi DATABASE_URL di .env sebelum menjalankan PorsiPas.");
  }

  // The limit also covers waiting for a free connection. A hosted database is far away, so a busy moment takes longer than on a laptop.
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 15_000, ssl: needsEncryption(connectionString) ? { rejectUnauthorized: false } : undefined });
  // A host may close a connection that waits in the pool. The pool opens a new one, but without a listener Node would stop the server.
  pool.on("error", (error) => console.error("PorsiPas database:", error.message));
  return pool;
}

export async function withTransaction<T>(pool: Pool, run: (client: PoolClient) => Promise<T>) {
  const client = await pool.connect();
  // A lost connection is reported twice, to the running query and as an event. Without a listener the event would stop the server.
  const alreadyReported = () => undefined;
  client.on("error", alreadyReported);
  try {
    await client.query("BEGIN");
    const result = await run(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    // On a lost connection the rollback fails too. PostgreSQL has undone the work by then, and the first error is the one that explains it.
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.off("error", alreadyReported);
    client.release();
  }
}

export function withBakeryTransaction<T>(pool: Pool, bakeryId: string, run: (client: PoolClient) => Promise<T>) {
  return withTransaction(pool, async (client) => {
    await client.query("SELECT 1 FROM bakeries WHERE id = $1 FOR NO KEY UPDATE", [bakeryId]);
    return run(client);
  });
}
