import type { Router } from "express";
import type { Pool, PoolClient } from "pg";
import { usernameProblem } from "../../shared/field-rules";
import { registrationClosed } from "../../shared/site";
import { recordQuietly } from "../activity/activity-log";
import { withTransaction } from "../database";
import { refuse, sendOperationResult } from "../http";
import type { SendMail } from "../mailer";
import { addressGroup, limitRequests } from "../request-limit";
import { readSiteSettings } from "../site";
import { existingAccountCodeMail, existingAccountMail, registrationCodeMail } from "./account-mail";
import { describeDuplicate, emailTaken, findAccount, findRecoverable, insertAccount, reopenAccount, usernameTaken } from "./account-store";
import { hashPassword, normalizeUsername, parseNewCredentials, sha256, verifyPassword, type Credentials } from "./credentials";
import {
  deliverCode, discardCodes, issueCode, parseCodeAnswer, readToken, redeemCode, wrongCode, type CodeAnswer, type IssuedCode,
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

/** Only the owner of the address learns that it already has an account. The form looks the same either way. */
async function writeMail(pool: Pool, email: string, code: string) {
  if (await findRecoverable(pool, email)) return existingAccountCodeMail(code);
  return await findAccount(pool, email) ? existingAccountMail() : registrationCodeMail(code);
}

async function sendCode(pool: Pool, sendMail: SendMail, email: string, { token, code }: IssuedCode) {
  return deliverCode(pool, sendMail, token, { to: email, ...await writeMail(pool, email, code) });
}

async function startRegistration(pool: Pool, sendMail: SendMail, { email, username, password }: Registration) {
  const passwordHash = await hashPassword(password);
  const issued = await withTransaction(pool, (client) => holdAccount(client, { email, username, passwordHash }));
  return "code" in issued ? sendCode(pool, sendMail, email, issued) : issued;
}

async function resendCode(pool: Pool, sendMail: SendMail, token: string) {
  const { rows: [pending] } = await pool.query<PendingAccount>(
    `SELECT c.email, p.username, p.password_hash AS "passwordHash"
     FROM pending_registrations p JOIN email_codes c USING (token_hash) WHERE p.token_hash = $1`, [sha256(token)],
  );
  if (!pending) return { status: 404, message: "Pendaftaran ini sudah tidak berlaku. Isi formulir pendaftaran lagi." };
  const issued = await withTransaction(pool, (client) => holdAccount(client, pending));
  return "code" in issued ? sendCode(pool, sendMail, pending.email, issued) : issued;
}

/**
 * The password decides, because one address can be submitted by several people. Whoever registered an address gets the same answer
 * for every address, also when it belongs to a disabled account or the superadmin, whose mail then explains it.
 */
export async function findUnverified(pool: Pool, name: string, password: string) {
  const { rows } = await pool.query<PendingAccount>(
    `SELECT c.email, p.username, p.password_hash AS "passwordHash"
     FROM pending_registrations p JOIN email_codes c USING (token_hash)
     WHERE c.email = $1 OR p.username = $1 ORDER BY c.created_at DESC LIMIT 3`, [name],
  );
  for (const pending of rows) {
    if (await verifyPassword(password, pending.passwordHash)) return pending;
  }
}

/** Sends a new code at once. The password proves who asks, and the hourly limit still protects the address. */
export async function resumeRegistration(pool: Pool, sendMail: SendMail, pending: PendingAccount) {
  const issued = await withTransaction(pool, (client) => holdAccount(client, pending, 0));
  if (!("code" in issued)) {
    const { status, message, retryAfter } = { retryAfter: undefined, ...issued };
    return { status, message: `Akun ini belum diverifikasi. ${message}`, retryAfter };
  }
  const { email } = pending;
  return { ...await sendCode(pool, sendMail, email, issued), email };
}

async function openAccount(client: PoolClient, answer: CodeAnswer, visitor: string) {
  const proven = await redeemCode(client, "registration", answer, visitor);
  if (!("email" in proven)) return proven;
  const { email } = proven;
  const { rows: [{ username, passwordHash }] } = await client.query<PendingAccount>(
    `SELECT username, password_hash AS "passwordHash" FROM pending_registrations WHERE token_hash = $1`, [sha256(answer.token)],
  );
  await discardCodes(client, "registration", email);
  const existing = await findRecoverable(client, email);
  if (existing) {
    await reopenAccount(client, existing.bakeryId, { username, passwordHash });
    return { status: 200, bakeryId: existing.bakeryId, summary: "Masuk dengan kode email dan mengganti kata sandi" };
  }
  if (await findAccount(client, email)) return emailTaken;
  const bakeryId = await insertAccount(client, { bakeryName: username, email, username, passwordHash });
  return { status: 201, bakeryId, summary: "Membuat akun" };
}

async function completeRegistration(pool: Pool, answer: CodeAnswer, visitor: string) {
  try {
    return await withTransaction(pool, (client) => openAccount(client, answer, visitor));
  } catch (error) {
    return describeDuplicate(error);
  }
}

export function mountRegistration(api: Router, pool: Pool, sendMail: SendMail) {
  const limitCodes = limitRequests(10);
  api.post("/registration", limitCodes, async (request, response) => {
    const registration = parseRegistration(request.body ?? {});
    if (typeof registration === "string") return refuse(response, registration);
    // Whoever already has a code may still finish. Only new registrations wait.
    if (!(await readSiteSettings(pool)).registrationOpen) return sendOperationResult(response, { status: 403, message: registrationClosed });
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
    const { bakeryId, summary } = result;
    await recordQuietly(pool, request, bakeryId, { kind: "account", summary });
    return beginSession(pool, request, response, { bakeryId });
  });
}
