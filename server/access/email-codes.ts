import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { EMAIL_CODE_LENGTH, EMAIL_CODE_MINUTES, formatWait, RESEND_SECONDS } from "../../shared/accounts";
import { emailCodeProblem } from "../../shared/field-rules";
import {
  bannedSeconds, codeEntryLimit, countFailure, describeBan, forgetCodeFailures, lockAddress, readCodeFailures, saveCodeFailures, type CodeRefusal,
} from "./code-failures";
import type { Mail, SendMail } from "../mailer";
import { sha256 } from "./credentials";

const maxCodesPerHour = 5;

type CodePurpose = "registration" | "password-reset" | "current-email" | "email-change";
export type IssuedCode = { token: string; code: string };
export type CodeAnswer = { token: string; code: string };

/** Names the refused field, so the form can answer in the code boxes instead of in a distant message. */
export const wrongCode: CodeRefusal = { status: 400, field: "code", message: "Kode salah atau sudah tidak berlaku. Periksa email terbaru atau kirim kode baru." };

// The browser keeps the token and the owner of the address reads the code, so a leaked table reveals neither.
const hashCode = ({ token, code }: IssuedCode) => sha256(`${token}:${code}`);

export function readToken(value: unknown) {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value) ? value : null;
}

/** Returns the submitted token and code, or the reason they are refused. */
export function parseCodeAnswer(input: { token?: unknown; code?: unknown }): CodeAnswer | string {
  const problem = emailCodeProblem(input.code);
  if (problem) return problem;
  const token = readToken(input.token);
  return token ? { token, code: String(input.code).trim() } : wrongCode.message;
}

async function sendingLimit(
  client: PoolClient, purpose: CodePurpose, email: string, pauseSeconds: number,
): Promise<CodeRefusal | undefined> {
  await lockAddress(client, email);
  const ban = await bannedSeconds(client, email);
  if (ban) return { status: 429, retryAfter: ban, message: `${describeBan(ban).message} Coba lagi dalam ${formatWait(ban)}.` };
  const { rows: [recent] } = await client.query<{ sent: number; waitSeconds: number | null }>(
    `SELECT count(*)::int AS sent, ceil($3::int - extract(epoch FROM now() - max(created_at)))::int AS "waitSeconds"
     FROM email_codes WHERE email = $1 AND purpose = $2 AND created_at > now() - interval '1 hour'`,
    [email, purpose, pauseSeconds],
  );
  if (recent.waitSeconds !== null && recent.waitSeconds > 0) {
    return { status: 429, message: `Kode baru saja dikirim. Tunggu ${recent.waitSeconds} detik sebelum meminta lagi.` };
  }
  if (recent.sent >= maxCodesPerHour) return { status: 429, message: "Terlalu banyak kode diminta untuk email ini. Coba lagi satu jam lagi." };
}

export async function issueCode(
  client: PoolClient, purpose: CodePurpose, email: string, pauseSeconds = RESEND_SECONDS,
): Promise<IssuedCode | CodeRefusal> {
  const limit = await sendingLimit(client, purpose, email, pauseSeconds);
  if (limit) return limit;
  const issued: IssuedCode = {
    token: randomBytes(32).toString("hex"),
    code: String(randomInt(10 ** EMAIL_CODE_LENGTH)).padStart(EMAIL_CODE_LENGTH, "0"),
  };
  // Unverified accounts live as long as their code row, so a visitor can still finish registering a few days later.
  await client.query("DELETE FROM email_codes WHERE created_at < now() - interval '7 days'");
  await client.query(
    `INSERT INTO email_codes (token_hash, purpose, email, code_hash, expires_at)
     VALUES ($1, $2, $3, $4, now() + $5 * interval '1 minute')`,
    [sha256(issued.token), purpose, email, hashCode(issued), EMAIL_CODE_MINUTES],
  );
  return issued;
}

/** Sends the mail with a code. An undelivered code must not make the visitor wait before trying again. */
export async function deliverCode(pool: Pool, sendMail: SendMail, token: string, mail: Mail) {
  try {
    await sendMail(mail);
  } catch (error) {
    console.error("PorsiPas email:", error);
    await pool.query("DELETE FROM email_codes WHERE token_hash = $1", [sha256(token)]);
    return { status: 502, message: "Kode belum bisa dikirim ke email itu. Periksa alamatnya atau coba lagi nanti." };
  }
  return { status: 202, token };
}

type StoredCode = { email: string; codeHash: string; live: boolean };

async function readCode(client: PoolClient, purpose: CodePurpose, token: string) {
  const { rows } = await client.query<StoredCode>(
    `SELECT email, code_hash AS "codeHash", expires_at > now() AS live FROM email_codes WHERE token_hash = $1 AND purpose = $2`,
    [sha256(token), purpose],
  );
  return rows[0] as StoredCode | undefined;
}

/** Returns the proven address, or why the code is refused. Commit after a refusal too, or the wrong try is not counted. */
export async function redeemCode(
  client: PoolClient, purpose: CodePurpose, answer: CodeAnswer, visitor: string,
): Promise<{ email: string } | CodeRefusal> {
  const submitted = await readCode(client, purpose, answer.token);
  if (!submitted) return wrongCode;
  const { email } = submitted;
  await lockAddress(client, email);
  const failures = await readCodeFailures(client, email);
  const limit = codeEntryLimit(failures, new Date());
  if (limit) return limit;

  // Another request may have used the code while this one waited for the lock.
  const issued = await readCode(client, purpose, answer.token);
  if (!issued?.live) return wrongCode;
  if (timingSafeEqual(Buffer.from(issued.codeHash, "hex"), Buffer.from(hashCode(answer), "hex"))) {
    await forgetCodeFailures(client, email);
    return { email };
  }
  const now = new Date();
  const counted = countFailure(failures, visitor, now);
  await saveCodeFailures(client, email, counted);
  return codeEntryLimit(counted, now) ?? wrongCode;
}

export async function discardCodes(client: PoolClient, purpose: CodePurpose, email: string) {
  await client.query("DELETE FROM email_codes WHERE purpose = $1 AND email = $2", [purpose, email]);
}
