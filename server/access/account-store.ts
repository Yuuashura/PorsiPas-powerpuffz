import { randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type { BakeryAccount } from "../../shared/accounts";

type Database = Pool | PoolClient;
export type Account = { email: string; username: string | null; bakeryId: string | null; passwordHash: string; active: boolean };
export type NewAccount = { bakeryName: string; email: string; username: string | null; passwordHash: string };

export const emailTaken = { status: 409, message: "Email sudah dipakai akun lain." };
export const usernameTaken = { status: 409, field: "username", message: "Username sudah dipakai. Pilih username lain." };

export async function listAccounts(pool: Pool) {
  const { rows } = await pool.query<BakeryAccount>(
    `SELECT b.id AS "bakeryId", b.name AS "bakeryName", a.email, a.username, a.disabled_at IS NULL AS active
     FROM workspace_accounts a JOIN bakeries b ON b.id = a.bakery_id
     ORDER BY lower(b.name), a.email`,
  );
  return rows;
}

/** Usernames cannot contain "@", so one text never matches the email of one account and the username of another. */
export async function findAccount(database: Database, emailOrUsername: string): Promise<Account | undefined> {
  const { rows } = await database.query<Account>(
    `SELECT email, username, bakery_id AS "bakeryId", password_hash AS "passwordHash", disabled_at IS NULL AS active
     FROM workspace_accounts WHERE email = $1 OR username = $1
     UNION ALL SELECT email, NULL, NULL, password_hash, true FROM superadmins WHERE email = $1`, [emailOrUsername],
  );
  return rows[0];
}

export async function findBakeryAccount(database: Database, bakeryId: string) {
  const { rows } = await database.query<Pick<Account, "email" | "username" | "passwordHash">>(
    `SELECT email, username, password_hash AS "passwordHash" FROM workspace_accounts WHERE bakery_id = $1`, [bakeryId],
  );
  return rows[0] as (typeof rows)[number] | undefined;
}

/** Opens an empty planning workspace. Run it in a transaction, because a duplicate account must not leave a bakery behind. */
export async function insertAccount(client: PoolClient, { bakeryName, email, username, passwordHash }: NewAccount) {
  const bakeryId = randomUUID();
  await client.query("INSERT INTO bakeries (id, name, operation_mode) VALUES ($1, $2, 'planning')", [bakeryId, bakeryName]);
  await client.query(
    "INSERT INTO workspace_accounts (email, username, bakery_id, password_hash) VALUES ($1, $2, $3, $4)",
    [email, username, bakeryId, passwordHash],
  );
  await client.query(
    "INSERT INTO production_days (bakery_id, business_date) VALUES ($1, (now() AT TIME ZONE 'Asia/Jakarta')::date)", [bakeryId],
  );
  return bakeryId;
}

/** Explains a refused insertAccount, or returns undefined when the error means something else. */
export function describeDuplicate(error: unknown) {
  if (typeof error !== "object" || error === null || !("code" in error) || error.code !== "23505") return;
  return "constraint" in error && error.constraint === "workspace_accounts_username_key" ? usernameTaken : emailTaken;
}

const accountChanges = {
  password: "password_hash = $2",
  active: "disabled_at = CASE WHEN $2 THEN NULL ELSE COALESCE(disabled_at, now()) END",
};

// Change the account and end its sessions in one statement so an old session cannot outlive the change.
async function changeAccount(database: Database, bakeryId: string, change: keyof typeof accountChanges, value: string | boolean) {
  const { rowCount } = await database.query(
    `WITH changed AS (UPDATE workspace_accounts SET ${accountChanges[change]} WHERE bakery_id = $1 RETURNING bakery_id),
          ended AS (DELETE FROM workspace_sessions USING changed WHERE workspace_sessions.bakery_id = changed.bakery_id)
     SELECT 1 FROM changed`, [bakeryId, value],
  );
  return rowCount ? { status: 200 } : { status: 404, message: "Akun bakery tidak ditemukan." };
}

export function changePassword(database: Database, bakeryId: string, passwordHash: string) {
  return changeAccount(database, bakeryId, "password", passwordHash);
}

export function setAccountActive(database: Database, bakeryId: string, active: boolean) {
  return changeAccount(database, bakeryId, "active", active);
}
