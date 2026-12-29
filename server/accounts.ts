import { randomUUID } from "node:crypto";
import { Router, type RequestHandler } from "express";
import type { Pool } from "pg";
import type { BakeryAccount } from "../shared/accounts";
import { bakeryNameProblem, newPasswordProblem } from "../shared/field-rules";
import { hashPassword, isNewPassword, parseNewCredentials, type Credentials } from "./credentials";
import { withTransaction } from "./database";
import { refuse, sendOperationResult } from "./http";
import { bakeryName, currentSession } from "./workspace";

const emailTaken = { status: 409, message: "Email sudah dipakai akun lain." };

const requireSuperadmin: RequestHandler = (_request, response, next) => {
  if (currentSession(response).role === "superadmin") return next();
  response.status(403).json({ message: "Hanya superadmin yang dapat mengelola akun bakery." });
};

async function listAccounts(pool: Pool) {
  const { rows } = await pool.query<BakeryAccount>(
    `SELECT b.id AS "bakeryId", b.name AS "bakeryName", a.email, a.disabled_at IS NULL AS active
     FROM workspace_accounts a JOIN bakeries b ON b.id = a.bakery_id
     ORDER BY lower(b.name), a.email`,
  );
  return rows;
}

function isDuplicateKey(error: unknown) {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}

async function createAccount(pool: Pool, name: string, { email, password }: Credentials) {
  const { rowCount: superadminEmail } = await pool.query("SELECT 1 FROM superadmins WHERE email = $1", [email]);
  if (superadminEmail) return emailTaken;

  const bakeryId = randomUUID();
  const passwordHash = await hashPassword(password);
  try {
    await withTransaction(pool, async (client) => {
      await client.query("INSERT INTO bakeries (id, name, operation_mode) VALUES ($1, $2, 'planning')", [bakeryId, name]);
      await client.query(
        "INSERT INTO workspace_accounts (email, bakery_id, password_hash) VALUES ($1, $2, $3)", [email, bakeryId, passwordHash],
      );
      await client.query(
        "INSERT INTO production_days (bakery_id, business_date) VALUES ($1, (now() AT TIME ZONE 'Asia/Jakarta')::date)", [bakeryId],
      );
    });
  } catch (error) {
    if (isDuplicateKey(error)) return emailTaken;
    throw error;
  }
  return { status: 201, email };
}

const passwordChange = "password_hash = $2";
const activeChange = "disabled_at = CASE WHEN $2 THEN NULL ELSE COALESCE(disabled_at, now()) END";

// Change the account and end its sessions in one statement so an old session cannot outlive the change.
async function changeAccount(
  pool: Pool, bakeryId: string, change: typeof passwordChange | typeof activeChange, value: string | boolean,
) {
  const { rowCount } = await pool.query(
    `WITH changed AS (UPDATE workspace_accounts SET ${change} WHERE bakery_id = $1 RETURNING bakery_id),
          ended AS (DELETE FROM workspace_sessions USING changed WHERE workspace_sessions.bakery_id = changed.bakery_id)
     SELECT 1 FROM changed`, [bakeryId, value],
  );
  return rowCount ? { status: 200 } : { status: 404, message: "Akun bakery tidak ditemukan." };
}

export function mountAccounts(api: Router, pool: Pool) {
  const accounts = Router();
  accounts.use(requireSuperadmin);
  accounts.get("/", async (_request, response) => { response.json(await listAccounts(pool)); });
  accounts.post("/", async (request, response) => {
    const name = bakeryName(request.body?.name);
    if (!name) return refuse(response, bakeryNameProblem(request.body?.name));
    const credentials = parseNewCredentials(request.body ?? {});
    if (typeof credentials === "string") return refuse(response, credentials);
    return sendOperationResult(response, await createAccount(pool, name, credentials));
  });
  accounts.put("/:bakeryId/password", async (request, response) => {
    const password: unknown = request.body?.password;
    if (!isNewPassword(password)) return refuse(response, newPasswordProblem(password));
    return sendOperationResult(response,
      await changeAccount(pool, request.params.bakeryId, passwordChange, await hashPassword(password)));
  });
  accounts.put("/:bakeryId/active", async (request, response) => {
    const active: unknown = request.body?.active;
    if (typeof active !== "boolean") return refuse(response, "Pilih status akun aktif atau nonaktif.");
    return sendOperationResult(response, await changeAccount(pool, request.params.bakeryId, activeChange, active));
  });
  api.use("/accounts", accounts);
}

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
