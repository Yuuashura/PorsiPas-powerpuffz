import { createHash, randomBytes } from "node:crypto";
import type { Request, RequestHandler, Response, Router } from "express";
import type { Pool } from "pg";
import { PASSWORD_MAX_LENGTH } from "../shared/accounts";
import { isIntegerInRange } from "../shared/counts";
import { bakeryNameProblem, isClockTime, openingHoursProblem } from "../shared/field-rules";
import { bakeryTimezones, MAX_DAILY_TRAYS, type BakeryProfile, type OperationMode, type Session, type Workspace } from "../shared/workspace";
import { normalizeAccountEmail, verifyPassword } from "./credentials";
import { refuse } from "./http";

const cookieName = "porsipas_session";
const sessionDays = 7;

export function bakeryName(value: unknown) {
  return typeof value === "string" && !bakeryNameProblem(value) ? value.trim() : null;
}

function cookieToken(request: Request) {
  const entry = request.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`));
  const token = entry?.slice(cookieName.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

async function readSession(pool: Pool, request: Request): Promise<Session | null> {
  const token = cookieToken(request);
  if (!token) return null;
  const { rows: [session] } = await pool.query<{ superadminEmail: string | null; workspace: Workspace | null }>(
    `SELECT s.superadmin_email AS "superadminEmail",
            CASE WHEN b.id IS NOT NULL THEN jsonb_build_object(
              'bakeryId', b.id, 'bakeryName', b.name, 'email', a.email, 'timezone', b.timezone, 'operationMode', b.operation_mode
            ) END AS workspace
     FROM workspace_sessions s
     LEFT JOIN workspace_accounts a ON a.bakery_id = s.bakery_id AND a.disabled_at IS NULL
     LEFT JOIN bakeries b ON b.id = a.bakery_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [hashToken(token)],
  );
  if (session?.superadminEmail) return { role: "superadmin", email: session.superadminEmail };
  return session?.workspace ? { role: "bakery", ...session.workspace } : null;
}

type Account = { email: string; bakeryId: string | null; passwordHash: string; active: boolean };

async function findAccount(pool: Pool, email: string): Promise<Account | undefined> {
  const { rows } = await pool.query<Account>(
    `SELECT email, bakery_id AS "bakeryId", password_hash AS "passwordHash", disabled_at IS NULL AS active
     FROM workspace_accounts WHERE email = $1
     UNION ALL SELECT email, NULL, password_hash, true FROM superadmins WHERE email = $1`, [email],
  );
  return rows[0];
}

async function beginSession(pool: Pool, request: Request, response: Response, { email, bakeryId }: Account) {
  const token = randomBytes(32).toString("hex");
  await pool.query(
    `INSERT INTO workspace_sessions (token_hash, bakery_id, superadmin_email, expires_at)
     VALUES ($1, $2, $3, now() + $4 * interval '1 day')`,
    [hashToken(token), bakeryId, bakeryId ? null : email, sessionDays],
  );
  response.cookie(cookieName, token, {
    httpOnly: true, sameSite: "strict", secure: request.secure, path: "/", maxAge: sessionDays * 86_400_000,
  });
  return response.json({ signedIn: true });
}

export function currentSession(response: Response): Session {
  return response.locals.session;
}

export function workspaceId(response: Response): string {
  return response.locals.bakeryId;
}

export function operationMode(response: Response): OperationMode {
  return response.locals.operationMode;
}

export function mountSessions(api: Router, pool: Pool) {
  api.use((request, response, next) => {
    if (request.method !== "GET" && request.get("Sec-Fetch-Site") === "cross-site") {
      return response.status(403).json({ message: "Buka PorsiPas untuk mengirim perubahan." });
    }
    next();
  });
  api.get("/session", async (request, response) => { response.json(await readSession(pool, request)); });
  api.post("/session/login", async (request, response) => {
    const email = normalizeAccountEmail(request.body?.email);
    const password: unknown = request.body?.password;
    if (!email || typeof password !== "string" || password.length > PASSWORD_MAX_LENGTH) {
      return refuse(response, "Isi email dan kata sandi yang valid.");
    }
    const account = await findAccount(pool, email);
    if (!await verifyPassword(password, account?.passwordHash) || !account) {
      return response.status(401).json({ message: "Email atau kata sandi tidak sesuai." });
    }
    if (!account.active) return response.status(403).json({ message: "Akun ini dinonaktifkan. Hubungi superadmin PorsiPas." });
    return beginSession(pool, request, response, account);
  });
  api.post("/session/logout", async (request, response) => {
    const token = cookieToken(request);
    if (token) await pool.query("DELETE FROM workspace_sessions WHERE token_hash = $1", [hashToken(token)]);
    response.clearCookie(cookieName, { path: "/" }).json({ signedIn: false });
  });
  api.use(async (request, response, next) => {
    const session = await readSession(pool, request);
    if (!session) return response.status(401).json({ message: "Masuk untuk mengakses PorsiPas." });
    response.locals.session = session;
    next();
  });
}

export const requireBakery: RequestHandler = (_request, response, next) => {
  const session = currentSession(response);
  if (session.role !== "bakery") {
    return void response.status(403).json({ message: "Akun superadmin tidak memiliki ruang kerja bakery." });
  }
  response.locals.bakeryId = session.bakeryId;
  response.locals.operationMode = session.operationMode;
  next();
};

/** Returns a profile that can be stored, or the reason it is refused. */
function parseProfile(input: Partial<BakeryProfile>, planning: boolean): BakeryProfile | string {
  const name = bakeryName(input.name);
  if (!name) return bakeryNameProblem(input.name);
  const timezone = bakeryTimezones.find(zone => zone.id === input.timezone);
  if (!timezone) return "Pilih zona waktu bakery.";
  const { openingTime, closingTime, trayCapacity = null } = input;
  if (!isClockTime(openingTime) || !isClockTime(closingTime) || openingTime >= closingTime) {
    return openingHoursProblem(openingTime, closingTime);
  }
  // Only the planning mode uses the oven limit, and saving it empty would silently remove that limit.
  if (planning && !isIntegerInRange(trayCapacity, 1, MAX_DAILY_TRAYS)) {
    return `Isi kapasitas oven dengan bilangan bulat 1 sampai ${MAX_DAILY_TRAYS.toLocaleString("id-ID")} loyang.`;
  }
  return { name, timezone: timezone.id, openingTime, closingTime, trayCapacity: planning ? trayCapacity : null };
}

export function mountBakeryProfile(api: Router, pool: Pool) {
  api.get("/profile", async (_request, response) => {
    const { rows } = await pool.query<BakeryProfile>(
      `SELECT name, timezone, daily_tray_capacity AS "trayCapacity",
              left(opens_at::text, 5) AS "openingTime", left(closes_at::text, 5) AS "closingTime"
       FROM bakeries WHERE id = $1`, [workspaceId(response)],
    );
    response.json(rows[0]);
  });
  api.put("/profile", async (request, response) => {
    const profile = parseProfile(request.body ?? {}, operationMode(response) === "planning");
    if (typeof profile === "string") return refuse(response, profile);
    await pool.query(
      `UPDATE bakeries SET name = $2, timezone = $3, opens_at = $4, closes_at = $5,
         daily_tray_capacity = CASE WHEN operation_mode = 'planning' THEN $6 ELSE daily_tray_capacity END
       WHERE id = $1`,
      [workspaceId(response), profile.name, profile.timezone, profile.openingTime, profile.closingTime, profile.trayCapacity],
    );
    return response.json(profile);
  });
}
