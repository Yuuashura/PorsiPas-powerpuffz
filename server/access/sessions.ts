import { randomBytes } from "node:crypto";
import type { Request, RequestHandler, Response } from "express";
import type { Pool } from "pg";
import type { Session, Workspace } from "../../shared/workspace";
import { currentSession } from "../session-context";
import { sha256 } from "./credentials";

const cookieName = "porsipas_session";
const sessionDays = 7;

/** `verifiedHash` is the password a login was checked against. */
type SessionOwner = { bakeryId: string; verifiedHash?: string } | { superadminEmail: string };

function cookieToken(request: Request) {
  const entry = request.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`));
  const token = entry?.slice(cookieName.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? token : null;
}

export async function readSession(pool: Pool, request: Request): Promise<Session | null> {
  const token = cookieToken(request);
  if (!token) return null;
  const { rows: [session] } = await pool.query<{ superadminEmail: string | null; workspace: Workspace | null }>(
    `SELECT s.superadmin_email AS "superadminEmail",
            CASE WHEN b.id IS NOT NULL THEN jsonb_build_object(
              'bakeryId', b.id, 'bakeryName', b.name, 'email', a.email, 'username', a.username,
              'timezone', b.timezone, 'operationMode', b.operation_mode
            ) END AS workspace
     FROM workspace_sessions s
     LEFT JOIN workspace_accounts a ON a.bakery_id = s.bakery_id AND a.disabled_at IS NULL
     LEFT JOIN bakeries b ON b.id = a.bakery_id
     WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha256(token)],
  );
  if (session?.superadminEmail) return { role: "superadmin", email: session.superadminEmail };
  return session?.workspace ? { role: "bakery", ...session.workspace } : null;
}

/**
 * Checking a password takes a moment, in which the account can get another password or be disabled.
 * The lock waits for such a change, and then this finds no account to open.
 */
function storeBakerySession(pool: Pool, token: string, { bakeryId, verifiedHash }: { bakeryId: string; verifiedHash?: string }) {
  return pool.query(
    `INSERT INTO workspace_sessions (token_hash, bakery_id, expires_at)
     SELECT $1, bakery_id, now() + $3 * interval '1 day' FROM workspace_accounts
     WHERE bakery_id = $2 AND disabled_at IS NULL AND password_hash = COALESCE($4, password_hash) FOR SHARE`,
    [sha256(token), bakeryId, sessionDays, verifiedHash ?? null],
  );
}

function storeSuperadminSession(pool: Pool, token: string, { superadminEmail }: { superadminEmail: string }) {
  return pool.query(
    "INSERT INTO workspace_sessions (token_hash, superadmin_email, expires_at) VALUES ($1, $2, now() + $3 * interval '1 day')",
    [sha256(token), superadminEmail, sessionDays],
  );
}

/** `onOpened` runs once the session exists and before the answer, so a refused sign-in is never noted as a successful one. */
export async function beginSession(pool: Pool, request: Request, response: Response, owner: SessionOwner, onOpened?: () => Promise<void>) {
  const token = randomBytes(32).toString("hex");
  const { rowCount } = await ("bakeryId" in owner ? storeBakerySession(pool, token, owner) : storeSuperadminSession(pool, token, owner));
  if (!rowCount) return response.status(401).json({ message: "Akun ini baru saja berubah. Masuk lagi." });
  await onOpened?.();
  response.cookie(cookieName, token, {
    httpOnly: true, sameSite: "strict", secure: request.secure, path: "/", maxAge: sessionDays * 86_400_000,
  });
  return response.json({ signedIn: true });
}

export async function endSession(pool: Pool, request: Request, response: Response) {
  const token = cookieToken(request);
  if (token) await pool.query("DELETE FROM workspace_sessions WHERE token_hash = $1", [sha256(token)]);
  response.clearCookie(cookieName, { path: "/" }).json({ signedIn: false });
}

export const refuseCrossSiteWrites: RequestHandler = (request, response, next) => {
  if (request.method !== "GET" && request.get("Sec-Fetch-Site") === "cross-site") {
    return void response.status(403).json({ message: "Buka PorsiPas untuk mengirim perubahan." });
  }
  next();
};

export function requireSession(pool: Pool): RequestHandler {
  return async (request, response, next) => {
    const session = await readSession(pool, request);
    if (!session) return void response.status(401).json({ message: "Masuk untuk mengakses PorsiPas." });
    response.locals.session = session;
    next();
  };
}

export const requireSuperadmin: RequestHandler = (_request, response, next) => {
  if (currentSession(response).role === "superadmin") return next();
  response.status(403).json({ message: "Hanya admin PorsiPas yang bisa membuka bagian ini." });
};

export const requireBakery: RequestHandler = (_request, response, next) => {
  const session = currentSession(response);
  if (session.role !== "bakery") {
    return void response.status(403).json({ message: "Akun superadmin tidak memiliki ruang kerja bakery." });
  }
  response.locals.bakeryId = session.bakeryId;
  response.locals.operationMode = session.operationMode;
  next();
};
