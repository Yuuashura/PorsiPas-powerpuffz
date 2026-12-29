import type { Router } from "express";
import type { Pool, PoolClient } from "pg";
import { usernameProblem } from "../../shared/field-rules";
import { recordQuietly } from "../activity/activity-log";
import { withTransaction } from "../database";
import { refuse, sendOperationResult } from "../http";
import type { SendMail } from "../mailer";
import { addressGroup, limitRequests } from "../request-limit";
import { existingAccountMail, registrationCodeMail } from "./account-mail";
import { describeDuplicate, findAccount, insertAccount, usernameTaken } from "./account-store";
import { hashPassword, normalizeUsername, parseNewCredentials, sha256, verifyPassword, type Credentials } from "./credentials";
import {
  discardCodes, issueCode, parseCodeAnswer, readToken, redeemCode, wrongCode, type CodeAnswer, type IssuedCode,
} from "./email-codes";
import { beginSession } from "./sessions";

type Registration = Credentials & { username: string };
export type PendingAccount = { email: string; username: string; passwordHash: string };

/** Returns a registration that can be stored, or the reason it is refused. */
function parseRegistration(input: { email?: unknown; username?: unknown; password?: unknown }): Registration | string {
  const username = normalizeUsername(input.username);
  if (!username) return usernameProblem(input.username);
  const credentials = parseNewCredentials(input);
  return typeof credentials === "string" ? credentials : { ...credentials, username };
}

async function holdAccount(client: PoolClient, { email, username, passwordHash }: PendingAccount, pauseSeconds?: number) {
  if (await findAccount(client, username)) return usernameTaken;
  const issued = await issueCode(client, "registration", email, pauseSeconds);
  if ("code" in issued) {
    await client.query("INSERT INTO pending_registrations (token_hash, username, password_hash) VALUES ($1, $2, $3)",
      [sha256(issued.token), username, passwordHash]);
  }
  return issued;
}

async function deliverCode(pool: Pool, sendMail: SendMail, email: string, { token, code }: IssuedCode) {
  const mail = await findAccount(pool, email) ? existingAccountMail() : registrationCodeMail(code);
  try {
    await sendMail({ to: email, ...mail });
  } catch (error) {
    console.error("PorsiPas email:", error);
    // An undelivered code must not make the visitor wait before trying again.
    await pool.query("DELETE FROM email_codes WHERE token_hash = $1", [sha256(token)]);
    return { status: 502, message: "Kode belum bisa dikirim ke email itu. Periksa alamatnya atau coba lagi nanti." };
  }
  return { status: 202, token };
}

async function startRegistration(pool: Pool, sendMail: SendMail, { email, username, password }: Registration) {
  const passwordHash = await hashPassword(password);
  const issued = await withTransaction(pool, (client) => holdAccount(client, { email, username, passwordHash }));
  return "code" in issued ? deliverCode(pool, sendMail, email, issued) : issued;
}

async function resendCode(pool: Pool, sendMail: SendMail, token: string) {
  const { rows: [pending] } = await pool.query<PendingAccount>(
    `SELECT c.email, p.username, p.password_hash AS "passwordHash"
     FROM pending_registrations p JOIN email_codes c USING (token_hash) WHERE p.token_hash = $1`, [sha256(token)],
  );
  if (!pending) return { status: 404, message: "Pendaftaran ini sudah tidak berlaku. Isi formulir pendaftaran lagi." };
  const issued = await withTransaction(pool, (client) => holdAccount(client, pending));
  return "code" in issued ? deliverCode(pool, sendMail, pending.email, issued) : issued;
}

/** Finds a registration that still waits for its code. The password decides, because one address can be submitted by several people. */
export async function findUnverified(pool: Pool, name: string, password: string) {
  const { rows } = await pool.query<PendingAccount>(
    `SELECT c.email, p.username, p.password_hash AS "passwordHash"
     FROM pending_registrations p JOIN email_codes c USING (token_hash)
     WHERE c.email = $1 OR p.username = $1 ORDER BY c.created_at DESC LIMIT 3`, [name],
  );
  for (const pending of rows) if (await verifyPassword(password, pending.passwordHash)) return pending;
}

/** Sends a new code at once. The password proves who asks, and the hourly limit still protects the address. */
export async function resumeRegistration(pool: Pool, sendMail: SendMail, pending: PendingAccount) {
  const issued = await withTransaction(pool, (client) => holdAccount(client, pending, 0));
  if (!("code" in issued)) {
    const { status, message, retryAfter } = { retryAfter: undefined, ...issued };
    return { status, message: `Akun ini belum diverifikasi. ${message}`, retryAfter };
  }
  const { email } = pending;
  return { ...await deliverCode(pool, sendMail, email, issued), email };
}

async function openAccount(client: PoolClient, answer: CodeAnswer, visitor: string) {
  const proven = await redeemCode(client, "registration", answer, visitor);
  if (!("email" in proven)) return proven;
  const { email } = proven;
  const { rows: [{ username, passwordHash }] } = await client.query<PendingAccount>(
    `SELECT username, password_hash AS "passwordHash" FROM pending_registrations WHERE token_hash = $1`, [sha256(answer.token)],
  );
  const bakeryId = await insertAccount(client, { bakeryName: username, email, username, passwordHash });
  await discardCodes(client, "registration", email);
  return { status: 201, bakeryId };
}

async function completeRegistration(pool: Pool, answer: CodeAnswer, visitor: string) {
  try {
    return await withTransaction(pool, (client) => openAccount(client, answer, visitor));
  } catch (error) {
    const duplicate = describeDuplicate(error);
    if (duplicate) return duplicate;
    throw error;
  }
}

export function mountRegistration(api: Router, pool: Pool, sendMail: SendMail) {
  const limitCodes = limitRequests(10);
  api.post("/registration", limitCodes, async (request, response) => {
    const registration = parseRegistration(request.body ?? {});
    if (typeof registration === "string") return refuse(response, registration);
    return sendOperationResult(response, await startRegistration(pool, sendMail, registration));
  });
  api.post("/registration/resend", limitCodes, async (request, response) => {
    const token = readToken(request.body?.token);
    if (!token) return refuse(response, wrongCode.message);
    return sendOperationResult(response, await resendCode(pool, sendMail, token));
  });
  api.post("/registration/confirm", limitRequests(60), async (request, response) => {
    const answer = parseCodeAnswer(request.body ?? {});
    if (typeof answer === "string") return refuse(response, answer);
    const result = await completeRegistration(pool, answer, addressGroup(request.ip));
    if (!("bakeryId" in result)) return sendOperationResult(response, result);
    await recordQuietly(pool, request, result.bakeryId, { kind: "account", summary: "Membuat akun" });
    return beginSession(pool, request, response, { bakeryId: result.bakeryId });
  });
}
