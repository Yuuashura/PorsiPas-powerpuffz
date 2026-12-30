import { readFile } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";
import type { Pool, PoolClient } from "pg";
import { ensureSuperadmin, type SuperadminInput } from "./access/superadmin";
import { ensureSiteSettings } from "./site";
import { withTransaction } from "./database";

const schemaFile = new URL("../db/schema.sql", import.meta.url);
const retryMs = 5000;

/** Every "table.column" of the schema this connection works in. */
async function readColumns(client: PoolClient) {
  const { rows } = await client.query<{ name: string }>(
    `SELECT table_name || '.' || column_name AS name FROM information_schema.columns
     WHERE table_schema = current_schema() ORDER BY table_name, ordinal_position`,
  );
  return rows.map(({ name }) => name);
}

/** Builds the tables a second time beside the real ones and undoes it, so schema.sql stays the only description of a complete database. */
async function readExpectedColumns(client: PoolClient, schema: string) {
  await client.query("SAVEPOINT before_check; CREATE SCHEMA porsipas_check; SET LOCAL search_path TO porsipas_check");
  await client.query(schema);
  const columns = await readColumns(client);
  await client.query("ROLLBACK TO SAVEPOINT before_check");
  return columns;
}

const without = (names: string[], known: string[]) => names.filter((name) => !known.includes(name));
const tablesOf = (columns: string[]) => [...new Set(columns.map((column) => column.split(".")[0]))];

/**
 * Hosted databases such as Supabase also offer every table through a public web API. Row security without a policy closes that door,
 * while the owner of the tables, which is this app, still reads everything.
 */
function closePublicAccess(client: PoolClient, tables: string[]) {
  return client.query(tables.map((name) => `ALTER TABLE ${name} ENABLE ROW LEVEL SECURITY`).join("; "));
}

function describePreparation(before: string[], after: string[], tableCount: number) {
  if (!before.includes("bakeries.id")) return `Database kosong. ${tableCount} tabel PorsiPas dibuat.`;
  const tables = without(tablesOf(after), tablesOf(before));
  const columns = without(after, before).filter((column) => !tables.includes(column.split(".")[0]));
  const added = [...tables.map((name) => `tabel ${name}`), ...columns.map((name) => `kolom ${name}`)];
  return added.length ? `Database dilengkapi dengan ${added.join(", ")}.` : `Database lengkap, ${tableCount} tabel.`;
}

/**
 * Creates what is missing and leaves everything that exists as it is. Returns what happened, or throws without changing anything.
 * `acceptOtherTables` is for the setup command, where someone chose the database on purpose.
 */
export async function prepareDatabase(pool: Pool, acceptOtherTables = false) {
  const schema = await readFile(schemaFile, "utf8");
  return withTransaction(pool, async (client) => {
    // Two servers that start together wait for each other. A forgotten open transaction may not block the start forever.
    await client.query("SET LOCAL lock_timeout = '10s'; SELECT pg_advisory_xact_lock(hashtext('porsipas schema'))");
    const before = await readColumns(client);
    if (before.length && !before.includes("bakeries.id") && !acceptOtherTables) {
      throw new Error("Database ini berisi tabel lain, bukan PorsiPas. Periksa DATABASE_URL, atau jalankan npm run db:setup jika memang database ini yang dipakai.");
    }
    await client.query(schema);
    const after = await readColumns(client);
    const expected = await readExpectedColumns(client, schema);
    const missing = without(expected, after);
    if (missing.length) throw new Error(`Kolom ${missing.join(", ")} hilang dan datanya tidak bisa dibuat ulang. Pulihkan dari cadangan.`);
    const tables = tablesOf(expected);
    await closePublicAccess(client, tables);
    return describePreparation(before, after, tables.length);
  });
}

const wrongPassword = "28P01";
const connectionProblems: Record<string, string> = {
  ENOTFOUND: "Alamat di DATABASE_URL tidak ditemukan. Untuk Supabase, pakai alamat Session pooler, karena alamat db.* membutuhkan IPv6.",
  ECONNREFUSED: "PostgreSQL belum berjalan di alamat DATABASE_URL.",
  [wrongPassword]: "Nama pengguna atau kata sandi di DATABASE_URL salah. Perbaiki .env, lalu jalankan ulang aplikasi.",
  "3D000": "Database di DATABASE_URL belum ada. Buat dulu, misalnya dengan createdb.",
};

const errorCode = (error: unknown) => error instanceof Error && "code" in error ? String(error.code) : "";

function describeProblem(error: unknown) {
  return connectionProblems[errorCode(error)] ?? (error instanceof Error ? error.message : String(error));
}

/** What .env offers a database that has no superadmin and no website settings yet. */
type FirstValues = SuperadminInput & { contact?: { whatsapp?: string; email?: string } };

/** Returns the error that is left, or undefined once the database is ready. */
async function attempt(pool: Pool, first: FirstValues, previous?: unknown) {
  try {
    console.log(await prepareDatabase(pool));
    console.log(await ensureSuperadmin(pool, first));
    await ensureSiteSettings(pool, first.contact ?? {});
  } catch (error) {
    const problem = describeProblem(error);
    if (!previous || problem !== describeProblem(previous)) console.error(`Database belum siap. ${problem}`);
    return error;
  }
}

/** PostgreSQL may start later than the app. The same problem is only reported once. */
async function keepTrying(pool: Pool, first: FirstValues, failure: unknown) {
  let error: unknown = failure;
  // Hosts such as Supabase block an address that keeps sending a wrong password, so that one is not repeated.
  while (error && errorCode(error) !== wrongPassword) {
    await setTimeout(retryMs);
    error = await attempt(pool, first, error);
  }
}

/** Resolves after the first attempt, so pages can wait for new tables. A failed attempt is repeated in the background. */
export async function prepareUntilReady(pool: Pool, first: FirstValues) {
  void keepTrying(pool, first, await attempt(pool, first));
}
