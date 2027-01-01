import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import express from "express";
import { Pool } from "pg";
import type { MaterialStock, StockMovement } from "../shared/inventory";
import type { OperationDay } from "../shared/operations";
import type { Page } from "../shared/paging";
import type { ProductionDashboard } from "../shared/shifts";
import { hashPassword } from "../server/access/credentials";
import { saveSuperadmin } from "../server/access/superadmin";
import { createApi } from "../server/api";
import { connectDatabase } from "../server/database";
import type { Mail, SendMail } from "../server/mailer";

const shiftBakery = "dapur-roti";
export const planningBakery = "demo-perencanaan-porsipas";

/** Codes of the two breads both fixture bakeries sell. */
export const bread = "ROTI-CKT";
export const cheese = "ROTI-KJU";

export function apiClient(apiBaseUrl: string, sessionCookie: string) {
  async function request(path: string, body?: object, method = "POST") {
    return globalThis.fetch(`${apiBaseUrl}${path}`, {
      method: body ? method : "GET",
      headers: { Cookie: sessionCookie, "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
  }
  async function get<T>(path: string): Promise<T> {
    const response = await request(path);
    assert.equal(response.status, 200, await response.clone().text());
    return response.json();
  }
  return { request, get, dashboard: () => get<ProductionDashboard>("/dashboard") };
}

export type Api = ReturnType<typeof apiClient>;
type Credentials = { email: string; password: string };

export async function expectStatus(api: Api, path: string, expectedStatus: number, body?: object, method?: string) {
  const result = await api.request(path, body, method);
  assert.equal(result.status, expectedStatus, `${path} ${await result.clone().text()}`);
  return result;
}

/** What a form shows about a refusal. */
export async function refusal(response: Response): Promise<{ field?: string; message: string }> {
  const { field, message } = await response.json();
  return { field, message };
}

export async function signIn(base: string, { email, password }: Credentials) {
  const login = await expectStatus(apiClient(base, ""), "/session/login", 200, { identifier: email, password });
  return apiClient(base, login.headers.getSetCookie()[0].split(";")[0]);
}

export async function signInSuperadmin(pool: Pool, base: string) {
  const credentials = { email: "superadmin@example.test", password: randomUUID() };
  await saveSuperadmin(pool, credentials);
  return signIn(base, credentials);
}

export const readMaterials = (api: Api) => api.get<MaterialStock[]>("/inventory/materials");
export const readMovements = async (api: Api) => (await api.get<Page<StockMovement>>("/inventory/movements")).rows;
export const readBatches = async <Batch>(api: Api) => (await api.get<Page<Batch>>("/drying")).rows;

/** Counts the morning stock of the planning bakery, four chocolate and eight cheese breads. */
export async function confirmMorning(api: Api) {
  const { businessDate } = await api.get<OperationDay>("/operation-days/current");
  const dayPath = `/operation-days/${businessDate}`;
  await expectStatus(api, `${dayPath}/morning`, 200, {
    counts: [{ productCode: bread, units: 4 }, { productCode: cheese, units: 8 }],
  });
  return { businessDate, dayPath };
}

const readSql = (path: string) => readFile(new URL(path, import.meta.url), "utf8");

/** Gives a test its own empty place in the test database and removes it afterwards. */
export async function withEmptyDatabase(run: (pool: Pool) => Promise<void>) {
  const admin = connectDatabase();
  const schemaName = `test_porsipas_${randomBytes(6).toString("hex")}`;
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, options: `-c search_path=${schemaName}` });
  try {
    await admin.query(`CREATE SCHEMA ${schemaName}`);
    await run(pool);
  } finally {
    await pool.end();
    await admin.query(`DROP SCHEMA IF EXISTS ${schemaName} CASCADE`);
    await admin.end();
  }
}

type BakeryTest = (context: { api: Api; pool: Pool; base: string; schema: string; mailbox: Mail[] }) => Promise<void>;

export const withBakery = (run: BakeryTest, planning = false, sendMail?: SendMail) => withEmptyDatabase(async (pool) => {
  const mailbox: Mail[] = [];
  const app = express().use("/api", createApi(pool, sendMail ?? (async (mail) => { mailbox.push(mail); })));
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const schema = await readSql("../db/schema.sql");
    await pool.query(schema);
    await pool.query(await readSql("./fixtures/shift-bakery.sql"));
    if (planning) await pool.query(await readSql("./fixtures/planning-bakery.sql"));

    const credentials = { email: "bakery@example.test", password: randomUUID() };
    await pool.query("INSERT INTO workspace_accounts (email, bakery_id, password_hash) VALUES ($1, $2, $3)",
      [credentials.email, planning ? planningBakery : shiftBakery, await hashPassword(credentials.password)]);
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
    await run({ api: await signIn(base, credentials), pool, base, schema, mailbox });
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
