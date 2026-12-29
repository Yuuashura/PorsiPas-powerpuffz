import assert from "node:assert/strict";
import { test } from "node:test";
import { withTransaction } from "../server/database";
import { withEmptyDatabase } from "./harness";

test("a transaction that fails is undone and throws its own error", () => withEmptyDatabase(async (pool) => {
  await pool.query("CREATE TABLE notes (words text)");
  await assert.rejects(withTransaction(pool, async (client) => {
    await client.query("INSERT INTO notes VALUES ('batal')");
    throw new Error("berhenti di tengah");
  }), /berhenti di tengah/);
  assert.equal((await pool.query("SELECT 1 FROM notes")).rowCount, 0);
}));

test("a lost connection reports its own error, not the rollback that failed after it", () => withEmptyDatabase(async (pool) => {
  pool.on("error", () => undefined);
  // Windows reports a reset connection here, Linux the message of PostgreSQL.
  await assert.rejects(withTransaction(pool, (client) => client.query("SELECT pg_terminate_backend(pg_backend_pid())")),
    ({ message }: Error) => /ECONNRESET|terminat/.test(message));
  assert.deepEqual((await pool.query("SELECT 1 AS ok")).rows, [{ ok: 1 }]);
}));
