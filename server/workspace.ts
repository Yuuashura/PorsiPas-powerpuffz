import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import type { Request, Response, Router } from "express";
import type { Pool } from "pg";
import { bakeryTimezones, type BakeryProfile, type Workspace } from "../shared/workspace";
import { withTransaction } from "./database";

const demoId = "dapur-unyil";
const cookieName = "porsipas_session";
const sessionDays = 7;
const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const validTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function cookieToken(request: Request) {
  const entry = request.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`));
  const token = entry?.slice(cookieName.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

async function readWorkspace(pool: Pool, request: Request) {
  const token = cookieToken(request);
  if (!token) return null;
  const { rows } = await pool.query<Workspace>(
    `SELECT b.id AS "bakeryId", b.name AS "bakeryName", a.email, b.timezone, b.id = $2 AS demo
     FROM workspace_sessions s JOIN bakeries b ON b.id = s.bakery_id
     LEFT JOIN workspace_accounts a ON a.bakery_id = b.id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token), demoId],
  );
  return rows[0] ?? null;
}

async function beginSession(pool: Pool, request: Request, response: Response, bakeryId: string) {
  const token = randomBytes(32).toString("hex");
  await pool.query(
    `INSERT INTO workspace_sessions (token_hash, bakery_id, expires_at) VALUES ($1, $2, now() + $3 * interval '1 day')`,
    [hashToken(token), bakeryId, sessionDays],
  );
  response.cookie(cookieName, token, {
    httpOnly: true, sameSite: "strict", secure: request.secure, path: "/", maxAge: sessionDays * 86_400_000,
  });
  return response.json({ signedIn: true });
}

function passwordHash(password: string, salt: string) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export function workspaceId(response: Response): string {
  return response.locals.bakeryId;
}

export function mountWorkspaceAccess(api: Router, pool: Pool) {
  api.use((request, response, next) => {
    if (request.method !== "GET" && request.get("Sec-Fetch-Site") === "cross-site") {
      return response.status(403).json({ message: "Buka PorsiPas untuk mengirim perubahan." });
    }
    next();
  });
  api.get("/session", async (request, response) => { response.json(await readWorkspace(pool, request)); });
  api.post("/session/demo", async (request, response) => {
    const existing = await pool.query("SELECT 1 FROM bakeries WHERE id = $1", [demoId]);
    if (!existing.rowCount) return response.status(404).json({ message: "Ruang demo belum disiapkan." });
    return beginSession(pool, request, response, demoId);
  });
  api.post("/session/login", async (request, response) => {
    const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
    const password: unknown = request.body?.password;
    if (email.length > 254 || !validEmail.test(email) || typeof password !== "string" || password.length > 128) {
      return response.status(400).json({ message: "Isi email dan kata sandi yang valid." });
    }
    const { rows } = await pool.query<{ bakery_id: string; password_hash: string }>(
      "SELECT bakery_id, password_hash FROM workspace_accounts WHERE email = $1", [email],
    );
    const account = rows[0];
    const [salt, expected] = account?.password_hash.split(":") ?? ["porsipas-login", "00".repeat(64)];
    const derived = await passwordHash(password, salt);
    if (!timingSafeEqual(derived, Buffer.from(expected, "hex")) || !account) {
      return response.status(401).json({ message: "Email atau kata sandi tidak sesuai." });
    }
    return beginSession(pool, request, response, account.bakery_id);
  });
  api.post("/session/register", async (request, response) => {
    const email = typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
    const name = typeof request.body?.name === "string" ? request.body.name.trim() : "";
    const password: unknown = request.body?.password;
    if (email.length > 254 || !validEmail.test(email) || !name || name.length > 100
      || typeof password !== "string" || password.length < 8 || password.length > 128) {
      return response.status(400).json({ message: "Isi nama bakery, email valid, dan kata sandi 8–128 karakter." });
    }
    const bakeryId = randomUUID();
    const salt = randomBytes(16).toString("hex");
    const key = await passwordHash(password, salt);
    try {
      await withTransaction(pool, async (client) => {
        await client.query("INSERT INTO bakeries (id, name) VALUES ($1, $2)", [bakeryId, name]);
        await client.query(
          "INSERT INTO workspace_accounts (email, bakery_id, password_hash) VALUES ($1, $2, $3)",
          [email, bakeryId, `${salt}:${key.toString("hex")}`],
        );
        await client.query(`INSERT INTO production_days (bakery_id, business_date) VALUES ($1, (now() AT TIME ZONE 'Asia/Jakarta')::date)`, [bakeryId]);
        await client.query(
          `INSERT INTO products (bakery_id, code, name, kind, variety, photo_index, units_per_tray)
           VALUES ($1, 'OLH-KRG', 'Roti Kering', 'Olahan', 'Hasil pengolahan sisa', 5, 1)`,
          [bakeryId],
        );
      });
    } catch (error) {
      if (typeof error === "object" && error && "code" in error && error.code === "23505") {
        return response.status(409).json({ message: "Email sudah terdaftar. Gunakan halaman Masuk." });
      }
      throw error;
    }
    return beginSession(pool, request, response, bakeryId);
  });
  api.post("/session/logout", async (request, response) => {
    const token = cookieToken(request);
    if (token) await pool.query("DELETE FROM workspace_sessions WHERE token_hash = $1", [hashToken(token)]);
    response.clearCookie(cookieName, { path: "/" }).json({ signedIn: false });
  });
  api.use(async (request, response, next) => {
    const workspace = await readWorkspace(pool, request);
    if (!workspace) return response.status(401).json({ message: "Masuk untuk mengakses ruang kerja bakery." });
    response.locals.bakeryId = workspace.bakeryId;
    next();
  });
}

function parseProfile(input: Partial<BakeryProfile> | null): BakeryProfile | null {
  if (!input) return null;
  const { name, trayCapacity, timezone, openingTime, closingTime } = input;
  if (typeof name !== "string" || !name.trim() || name.trim().length > 100
    || (trayCapacity !== null && (typeof trayCapacity !== "number" || !Number.isInteger(trayCapacity) || trayCapacity < 1 || trayCapacity > 10_000))
    || typeof timezone !== "string" || !bakeryTimezones.some(({ id }) => id === timezone)
    || typeof openingTime !== "string" || typeof closingTime !== "string"
    || !validTime.test(openingTime) || !validTime.test(closingTime) || openingTime >= closingTime) return null;
  return { name: name.trim(), trayCapacity, timezone, openingTime, closingTime };
}

export function mountBakeryProfile(api: Router, pool: Pool) {
  api.get("/profile", async (_request, response) => {
    const { rows } = await pool.query<BakeryProfile>(
      `SELECT name, daily_tray_capacity AS "trayCapacity", timezone,
              left(opens_at::text, 5) AS "openingTime", left(closes_at::text, 5) AS "closingTime"
       FROM bakeries WHERE id = $1`, [workspaceId(response)],
    );
    response.json(rows[0]);
  });
  api.put("/profile", async (request, response) => {
    const profile = parseProfile(request.body ?? null);
    if (!profile) return response.status(400).json({ message: "Periksa nama bakery, kapasitas, zona waktu, dan urutan jam operasional." });
    await pool.query(
      `UPDATE bakeries SET name = $2, daily_tray_capacity = $3, timezone = $4, opens_at = $5, closes_at = $6 WHERE id = $1`,
      [workspaceId(response), profile.name, profile.trayCapacity, profile.timezone, profile.openingTime, profile.closingTime],
    );
    return response.json(profile);
  });
}
