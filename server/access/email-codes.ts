import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { PoolClient } from "pg";
import { EMAIL_CODE_LENGTH, EMAIL_CODE_MINUTES, RESEND_SECONDS } from "../../shared/accounts";
import { emailCodeProblem } from "../../shared/field-rules";
import { sha256 } from "./credentials";

const maxAttempts = 5;
const maxCodesPerHour = 5;

export type CodePurpose = "registration" | "password-reset";
export type IssuedCode = { token: string; code: string };
export type CodeAnswer = { token: string; code: string };

export const wrongCode = { status: 400, message: "Kode salah atau sudah tidak berlaku. Periksa email terbaru atau kirim kode baru." };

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

async function sendingLimit(client: PoolClient, purpose: CodePurpose, email: string) {
  // Requests for one address wait for each other, so parallel requests cannot pass the limit together.
  await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [email]);
  const { rows: [recent] } = await client.query<{ sent: number; justSent: boolean }>(
    `SELECT count(*)::int AS sent,
            COALESCE(bool_or(created_at > now() - $3 * interval '1 second'), false) AS "justSent"
     FROM email_codes WHERE email = $1 AND purpose = $2 AND created_at > now() - interval '1 hour'`,
    [email, purpose, RESEND_SECONDS],
  );
  if (recent.justSent) return { status: 429, message: `Kode baru saja dikirim. Tunggu ${RESEND_SECONDS} detik sebelum meminta lagi.` };
  if (recent.sent >= maxCodesPerHour) return { status: 429, message: "Terlalu banyak kode diminta untuk email ini. Coba lagi satu jam lagi." };
}

export async function issueCode(client: PoolClient, purpose: CodePurpose, email: string) {
  const limit = await sendingLimit(client, purpose, email);
  if (limit) return limit;
  const issued: IssuedCode = {
    token: randomBytes(32).toString("hex"),
    code: String(randomInt(10 ** EMAIL_CODE_LENGTH)).padStart(EMAIL_CODE_LENGTH, "0"),
  };
  await client.query("DELETE FROM email_codes WHERE created_at < now() - interval '1 day'");
  await client.query(
    `INSERT INTO email_codes (token_hash, purpose, email, code_hash, attempts_left, expires_at)
     VALUES ($1, $2, $3, $4, $5, now() + $6 * interval '1 minute')`,
    [sha256(issued.token), purpose, email, hashCode(issued), maxAttempts, EMAIL_CODE_MINUTES],
  );
  return issued;
}

/** Spends one attempt and returns the proven address, or null. Commit after a wrong code too, or the attempt is not counted. */
export async function redeemCode(client: PoolClient, purpose: CodePurpose, answer: CodeAnswer) {
  const { rows: [issued] } = await client.query<{ email: string; codeHash: string }>(
    `UPDATE email_codes SET attempts_left = attempts_left - 1
     WHERE token_hash = $1 AND purpose = $2 AND attempts_left > 0 AND expires_at > now()
     RETURNING email, code_hash AS "codeHash"`,
    [sha256(answer.token), purpose],
  );
  const proven = issued && timingSafeEqual(Buffer.from(issued.codeHash, "hex"), Buffer.from(hashCode(answer), "hex"));
  return proven ? issued.email : null;
}

export async function discardCodes(client: PoolClient, purpose: CodePurpose, email: string) {
  await client.query("DELETE FROM email_codes WHERE purpose = $1 AND email = $2", [purpose, email]);
}
