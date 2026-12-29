import type { Router } from "express";
import type { Pool, PoolClient } from "pg";
import { usernameProblem } from "../../shared/field-rules";
import { withTransaction } from "../database";
import { refuse, sendOperationResult } from "../http";
import type { SendMail } from "../mailer";
import { limitRequests } from "../request-limit";
import { existingAccountMail, registrationCodeMail } from "./account-mail";
import { describeDuplicate, findAccount, insertAccount, usernameTaken } from "./account-store";
import { hashPassword, normalizeUsername, parseNewCredentials, sha256, type Credentials } from "./credentials";
import {
  discardCodes, issueCode, parseCodeAnswer, readToken, redeemCode, wrongCode, type CodeAnswer, type IssuedCode,
} from "./email-codes";
import { beginSession } from "./sessions";

type Registration = Credentials & { username: string };
type PendingAccount = { email: string; username: string; passwordHash: string };

/** Returns a registration that can be stored, or the reason it is refused. */
function parseRegistration(input: { email?: unknown; username?: unknown; password?: unknown }): Registration | string {
  const username = normalizeUsername(input.username);
  if (!username) return usernameProblem(input.username);
  const credentials = parseNewCredentials(input);
  return typeof credentials === "string" ? credentials : { ...credentials, username };
}

async function holdAccount(client: PoolClient, { email, username, passwordHash }: PendingAccount) {
  if (await findAccount(client, username)) return usernameTaken;
  const issued = await issueCode(client, "registration", email);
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

async function openAccount(client: PoolClient, answer: CodeAnswer) {
  const email = await redeemCode(client, "registration", answer);
  if (!email) return wrongCode;
  const { rows: [{ username, passwordHash }] } = await client.query<PendingAccount>(
    `SELECT username, password_hash AS "passwordHash" FROM pending_registrations WHERE token_hash = $1`, [sha256(answer.token)],
  );
  const bakeryId = await insertAccount(client, { bakeryName: username, email, username, passwordHash });
  await discardCodes(client, "registration", email);
  return { status: 201, bakeryId };
}

async function completeRegistration(pool: Pool, answer: CodeAnswer) {
  try {
    return await withTransaction(pool, (client) => openAccount(client, answer));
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
  api.post("/registration/confirm", limitRequests(30), async (request, response) => {
    const answer = parseCodeAnswer(request.body ?? {});
    if (typeof answer === "string") return refuse(response, answer);
    const result = await completeRegistration(pool, answer);
    return "bakeryId" in result ? beginSession(pool, request, response, result) : sendOperationResult(response, result);
  });
}
