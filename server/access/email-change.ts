import type { Router } from "express";
import type { Pool, PoolClient } from "pg";
import { EMAIL_CODE_MINUTES } from "../../shared/accounts";
import { emailProblem } from "../../shared/field-rules";
import { recordQuietly } from "../activity/activity-log";
import { withTransaction } from "../database";
import { refuse, sendOperationResult } from "../http";
import type { SendMail } from "../mailer";
import { addressGroup, limitRequests } from "../request-limit";
import { workspaceId } from "../session-context";
import { currentEmailCodeMail, emailChangeCodeMail, emailChangedMail, existingAccountMail } from "./account-mail";
import { describeDuplicate, emailTaken, findAccount, findBakeryAccount } from "./account-store";
import { lockAddress } from "./code-failures";
import { normalizeAccountEmail, sha256 } from "./credentials";
import { deliverCode, discardCodes, issueCode, parseCodeAnswer, readToken, redeemCode, wrongCode, type CodeAnswer, type IssuedCode } from "./email-codes";

/** The first code goes to the current address and proves who is asking. The second goes to the new address and proves that it can be read. */
type Step = "current-email" | "email-change";

const proofMissing = {
  status: 400, field: "proof",
  message: `Konfirmasi email sekarang belum ada atau sudah lewat ${EMAIL_CODE_MINUTES} menit. Mulai lagi dengan kode baru.`,
};

/** The code is kept beside the bakery that asked for it, so a token from another shop opens nothing. */
async function holdCode(client: PoolClient, step: Step, bakeryId: string, email: string) {
  const issued = await issueCode(client, step, email);
  if ("code" in issued) {
    await client.query("INSERT INTO pending_email_changes (token_hash, bakery_id) VALUES ($1, $2)", [sha256(issued.token), bakeryId]);
  }
  return issued;
}

async function findCodeEmail(pool: Pool, step: Step, bakeryId: string, token: string) {
  const { rows } = await pool.query<{ email: string }>(
    `SELECT c.email FROM pending_email_changes p JOIN email_codes c USING (token_hash)
     WHERE p.token_hash = $1 AND p.bakery_id = $2 AND c.purpose = $3`, [sha256(token), bakeryId, step],
  );
  return rows[0]?.email;
}

async function sendCurrentCode(pool: Pool, sendMail: SendMail, bakeryId: string) {
  const email = (await findBakeryAccount(pool, bakeryId))?.email ?? "";
  const issued = await withTransaction(pool, (client) => holdCode(client, "current-email", bakeryId, email));
  if (!("code" in issued)) return issued;
  // The form names this address, because another screen may have changed the email since the form was opened.
  return { ...await deliverCode(pool, sendMail, issued.token, { to: email, ...currentEmailCodeMail(issued.code) }), email };
}

async function acceptCurrentCode(client: PoolClient, answer: CodeAnswer, visitor: string) {
  const proven = await redeemCode(client, "current-email", answer, visitor);
  if (!("email" in proven)) return proven;
  // Entering the same code again must not stretch the time for the next step.
  await client.query("UPDATE pending_email_changes SET proven_at = COALESCE(proven_at, now()) WHERE token_hash = $1", [sha256(answer.token)]);
  return { status: 200 };
}

/** A proof lasts a few minutes, and only while the address it was sent to is still the current one. */
async function isCurrentEmailProven(client: PoolClient, bakeryId: string, token: string) {
  const { rowCount } = await client.query(
    `SELECT 1 FROM pending_email_changes p JOIN email_codes c USING (token_hash) JOIN workspace_accounts a USING (bakery_id)
     WHERE p.token_hash = $1 AND p.bakery_id = $2 AND c.purpose = 'current-email' AND c.email = a.email
       AND p.proven_at > now() - $3 * interval '1 minute' FOR SHARE OF a`, [sha256(token), bakeryId, EMAIL_CODE_MINUTES],
  );
  return rowCount === 1;
}

async function sendNewCode(pool: Pool, sendMail: SendMail, bakeryId: string, email: string, proof: string | null) {
  const issued = await withTransaction(pool, async (client) => {
    // Address first, account second, the same order as in applyNewEmail. Two open screens then never wait for each other.
    await lockAddress(client, email);
    if (proof === null || !await isCurrentEmailProven(client, bakeryId, proof)) return proofMissing;
    return holdCode(client, "email-change", bakeryId, email);
  });
  return "code" in issued ? deliverNewCode(pool, sendMail, email, issued) : issued;
}

/** A taken address gets a notice instead of a code, so this form never shows which addresses have an account. */
async function deliverNewCode(pool: Pool, sendMail: SendMail, email: string, { token, code }: IssuedCode) {
  const mail = await findAccount(pool, email) ? existingAccountMail() : emailChangeCodeMail(code);
  return deliverCode(pool, sendMail, token, { to: email, ...mail });
}

async function resendNewCode(pool: Pool, sendMail: SendMail, bakeryId: string, token: string | null) {
  const email = token && await findCodeEmail(pool, "email-change", bakeryId, token);
  if (!email) return { status: 404, message: "Permintaan ini sudah tidak berlaku. Mulai lagi dari kode ke email sekarang." };
  const issued = await withTransaction(pool, (client) => holdCode(client, "email-change", bakeryId, email));
  return "code" in issued ? deliverNewCode(pool, sendMail, email, issued) : issued;
}

async function applyNewEmail(client: PoolClient, answer: CodeAnswer, visitor: string, bakeryId: string) {
  const proven = await redeemCode(client, "email-change", answer, visitor);
  if (!("email" in proven)) return proven;
  return replaceEmail(client, bakeryId, proven.email);
}

/** Lock the new address first, as redeemCode does. */
export async function replaceEmail(client: PoolClient, bakeryId: string, email: string) {
  const holder = await findAccount(client, email);
  if (holder) return holder.bakeryId === bakeryId ? { status: 400, message: "Ini sudah menjadi email akun ini." } : emailTaken;
  const previous = await findBakeryAccount(client, bakeryId);
  if (!previous) return { status: 404, message: "Akun bakery tidak ditemukan." };
  // A code that was sent to the old address must not reset the password any more. Codes first, account second, as in a password reset.
  await discardCodes(client, "password-reset", previous.email);
  const { rowCount } = await client.query("UPDATE workspace_accounts SET email = $2 WHERE bakery_id = $1 AND email = $3", [bakeryId, email, previous.email]);
  // Another change of this account was faster. It has told the previous address and ended this change.
  if (!rowCount) return { status: 409, message: "Email akun ini baru saja diganti. Muat ulang halaman, lalu periksa kembali." };
  // Whatever else was proven with the old address ends here.
  await client.query("DELETE FROM email_codes c USING pending_email_changes p WHERE p.token_hash = c.token_hash AND p.bakery_id = $1", [bakeryId]);
  return { status: 200, email, previousEmail: previous.email };
}

type Accept<Result> = (client: PoolClient, answer: CodeAnswer, visitor: string, bakeryId: string) => Promise<Result>;

async function answerCode<Result>(
  pool: Pool, step: Step, accept: Accept<Result>, { bakeryId, body, visitor }: { bakeryId: string; body: object; visitor: string },
) {
  const answer = parseCodeAnswer(body);
  if (typeof answer === "string") return { status: 400, field: "code", message: answer };
  if (!await findCodeEmail(pool, step, bakeryId, answer.token)) return wrongCode;
  try {
    return await withTransaction(pool, (client) => accept(client, answer, visitor, bakeryId));
  } catch (error) {
    return describeDuplicate(error);
  }
}

export function mountEmailChange(api: Router, pool: Pool, sendMail: SendMail) {
  const limitCodes = limitRequests(10), limitAnswers = limitRequests(60);

  api.post("/account/email/current", limitCodes, async (_request, response) =>
    sendOperationResult(response, await sendCurrentCode(pool, sendMail, workspaceId(response))));

  api.post("/account/email/current/confirm", limitAnswers, async (request, response) => {
    const from = { bakeryId: workspaceId(response), body: request.body ?? {}, visitor: addressGroup(request.ip) };
    return sendOperationResult(response, await answerCode(pool, "current-email", acceptCurrentCode, from));
  });

  api.post("/account/email", limitCodes, async (request, response) => {
    const email = normalizeAccountEmail(request.body?.email);
    if (!email) return refuse(response, emailProblem(request.body?.email));
    const bakeryId = workspaceId(response);
    if ((await findBakeryAccount(pool, bakeryId))?.email === email) {
      return sendOperationResult(response, { status: 400, field: "email", message: "Ini sudah menjadi emailmu." });
    }
    return sendOperationResult(response, await sendNewCode(pool, sendMail, bakeryId, email, readToken(request.body?.proof)));
  });

  api.post("/account/email/resend", limitCodes, async (request, response) =>
    sendOperationResult(response, await resendNewCode(pool, sendMail, workspaceId(response), readToken(request.body?.token))));

  api.post("/account/email/confirm", limitAnswers, async (request, response) => {
    const bakeryId = workspaceId(response);
    const from = { bakeryId, body: request.body ?? {}, visitor: addressGroup(request.ip) };
    const result = await answerCode(pool, "email-change", applyNewEmail, from);
    if (!("previousEmail" in result)) return sendOperationResult(response, result);
    const { email, previousEmail } = result;
    await recordQuietly(pool, request, bakeryId, { kind: "account", summary: "Mengganti email", changes: [{ label: "Email", before: previousEmail, after: email }] });
    sendMail({ to: previousEmail, ...emailChangedMail() }).catch((error) => console.error("PorsiPas email:", error));
    return response.json({ email });
  });
}
