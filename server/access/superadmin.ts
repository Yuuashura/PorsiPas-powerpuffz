import type { Pool } from "pg";
import { withTransaction } from "../database";
import { hashPassword, parseNewCredentials } from "./credentials";

export async function saveSuperadmin(pool: Pool, input: { email?: string; password?: string }) {
  const credentials = parseNewCredentials(input);
  if (typeof credentials === "string") throw new Error(`Periksa SUPERADMIN_EMAIL dan SUPERADMIN_PASSWORD di .env. ${credentials}`);
  const { email, password } = credentials;
  const passwordHash = await hashPassword(password);
  await withTransaction(pool, async (client) => {
    const { rowCount } = await client.query("SELECT 1 FROM workspace_accounts WHERE email = $1", [email]);
    if (rowCount) throw new Error("SUPERADMIN_EMAIL sudah dipakai akun bakery. Gunakan email lain.");
    await client.query("DELETE FROM superadmins");
    await client.query("INSERT INTO superadmins (email, password_hash) VALUES ($1, $2)", [email, passwordHash]);
  });
}
