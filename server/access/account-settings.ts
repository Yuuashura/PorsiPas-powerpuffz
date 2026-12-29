import type { Request, Response, Router } from "express";
import type { Pool, PoolClient } from "pg";
import { emailProblem, newPasswordProblem, usernameProblem } from "../../shared/field-rules";
import { recordQuietly } from "../activity/activity-log";
import { withTransaction } from "../database";
import { refuse, sendOperationResult } from "../http";
import type { SendMail } from "../mailer";
import { addressGroup, limitRequests } from "../request-limit";
import { emailChangeCodeMail, emailChangedMail, existingAccountMail } from "./account-mail";
import { changePassword, describeDuplicate, emailTaken, findAccount, findBakeryAccount, usernameTaken } from "./account-store";
import { hashPassword, isNewPassword, normalizeAccountEmail, normalizeUsername, sha256, verifyPassword } from "./credentials";
import { discardCodes, issueCode, parseCodeAnswer, readToken, redeemCode, wrongCode, type CodeAnswer, type IssuedCode } from "./email-codes";
import { beginSession, workspaceId } from "./sessions";
import type { SignInFailures } from "./sign-in-failures";

const sameAsBefore = (field: string, message: string) => ({ status: 400, field, message });

async function changeUsername(pool: Pool, bakeryId: string, username: string) {
  // The username of the superadmin does not exist, so only other bakeries can hold it.
  const holder = await findAccount(pool, username);
  if (holder) return holder.bakeryId === bakeryId ? sameAsBefore("username", "Ini sudah menjadi usernamemu.") : usernameTaken;
  try {
    await pool.query("UPDATE workspace_accounts SET username = $2 WHERE bakery_id = $1", [bakeryId, username]);
  } catch (error) {
    const duplicate = describeDuplicate(error);
    if (duplicate) return duplicate;
    throw error;
  }
  return { status: 200 };
}

async function holdEmailChange(client: PoolClient, bakeryId: string, email: string) {
  const issued = await issueCode(client, "email-change", email);
  if ("code" in issued) {
    await client.query("INSERT INTO pending_email_changes (token_hash, bakery_id) VALUES ($1, $2)", [sha256(issued.token), bakeryId]);
  }
  return issued;
}

/** A taken address gets a notice instead of a code, so this form never shows which addresses have an account. */
async function deliverCode(pool: Pool, sendMail: SendMail, email: string, { token, code }: IssuedCode) {
  try {
    await sendMail({ to: email, ...await findAccount(pool, email) ? existingAccountMail() : emailChangeCodeMail(code) });
  } catch (error) {
    console.error("PorsiPas email:", error);
    await pool.query("DELETE FROM email_codes WHERE token_hash = $1", [sha256(token)]);
    return { status: 502, message: "Kode belum bisa dikirim ke email itu. Periksa alamatnya atau coba lagi nanti." };
  }
  return { status: 202, token };
}

async function requestEmailChange(pool: Pool, sendMail: SendMail, bakeryId: string, email: string) {
  const issued = await withTransaction(pool, (client) => holdEmailChange(client, bakeryId, email));
  return "code" in issued ? deliverCode(pool, sendMail, email, issued) : issued;
}

async function findRequestedEmail(pool: Pool, bakeryId: string, token: string) {
  const { rows } = await pool.query<{ email: string }>(
    "SELECT c.email FROM pending_email_changes p JOIN email_codes c USING (token_hash) WHERE p.token_hash = $1 AND p.bakery_id = $2",
    [sha256(token), bakeryId],
  );
  return rows[0]?.email;
}

async function applyEmailChange(client: PoolClient, bakeryId: string, answer: CodeAnswer, visitor: string) {
  const proven = await redeemCode(client, "email-change", answer, visitor);
  if (!("email" in proven)) return proven;
  const { email } = proven;
  if (await findAccount(client, email)) return emailTaken;
  const { rows: [previous] } = await client.query<{ email: string }>("SELECT email FROM workspace_accounts WHERE bakery_id = $1", [bakeryId]);
  await client.query("UPDATE workspace_accounts SET email = $2 WHERE bakery_id = $1", [bakeryId, email]);
  await discardCodes(client, "email-change", email);
  // A code that was sent to the old address must not reset the password any more.
  await discardCodes(client, "password-reset", previous.email);
  return { status: 200, email, previousEmail: previous.email };
}

async function confirmEmailChange(pool: Pool, bakeryId: string, answer: CodeAnswer, visitor: string) {
  if (!await findRequestedEmail(pool, bakeryId, answer.token)) return wrongCode;
  try {
    return await withTransaction(pool, (client) => applyEmailChange(client, bakeryId, answer, visitor));
  } catch (error) {
    const duplicate = describeDuplicate(error);
    if (duplicate) return duplicate;
    throw error;
  }
}

export function mountAccountSettings(api: Router, pool: Pool, sendMail: SendMail, failures: SignInFailures) {
  const limitCodes = limitRequests(10);

  /** An open screen in the shop must not be enough to take the account over, so every change asks for the password again. */
  async function currentPasswordProblem(request: Request, bakeryId: string) {
    const account = await findBakeryAccount(pool, bakeryId);
    const name = `akun ${bakeryId}`;
    const wait = failures.waitSeconds(request, name);
    if (wait) return `Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(wait / 60)} menit.`;
    failures.add(request, name);
    const password: unknown = request.body?.currentPassword;
    if (typeof password !== "string" || !await verifyPassword(password, account?.passwordHash)) {
      return `Kata sandi sekarang tidak sesuai. Sisa ${failures.left(request, name)} percobaan.`;
    }
    failures.clear(request, name);
    return "";
  }

  async function guard(request: Request, response: Response) {
    const message = await currentPasswordProblem(request, workspaceId(response));
    if (message) sendOperationResult(response, { status: 400, field: "currentPassword", message });
    return !message;
  }

  api.put("/account/username", async (request, response) => {
    const username = normalizeUsername(request.body?.username);
    if (!username) return refuse(response, usernameProblem(request.body?.username));
    if (!await guard(request, response)) return;
    const bakeryId = workspaceId(response);
    const before = (await findBakeryAccount(pool, bakeryId))?.username ?? undefined;
    const result = await changeUsername(pool, bakeryId, username);
    if (result.status === 200) {
      await recordQuietly(pool, request, bakeryId, { kind: "account", summary: "Mengganti username", changes: [{ label: "Username", before, after: username }] });
    }
    return sendOperationResult(response, result);
  });

  api.put("/account/password", async (request, response) => {
    const password: unknown = request.body?.password;
    if (!isNewPassword(password)) return refuse(response, newPasswordProblem(password));
    if (!await guard(request, response)) return;
    const bakeryId = workspaceId(response);
    await changePassword(pool, bakeryId, await hashPassword(password));
    await recordQuietly(pool, request, bakeryId, { kind: "account", summary: "Mengganti kata sandi" });
    // Every session ended with the old password. This device continues with a new one.
    return beginSession(pool, request, response, { bakeryId });
  });

  api.post("/account/email", limitCodes, async (request, response) => {
    const email = normalizeAccountEmail(request.body?.email);
    if (!email) return refuse(response, emailProblem(request.body?.email));
    if (!await guard(request, response)) return;
    const bakeryId = workspaceId(response);
    if ((await findBakeryAccount(pool, bakeryId))?.email === email) {
      return sendOperationResult(response, sameAsBefore("email", "Ini sudah menjadi emailmu."));
    }
    return sendOperationResult(response, await requestEmailChange(pool, sendMail, bakeryId, email));
  });

  api.post("/account/email/resend", limitCodes, async (request, response) => {
    const token = readToken(request.body?.token);
    const email = token && await findRequestedEmail(pool, workspaceId(response), token);
    if (!email) return response.status(404).json({ message: "Permintaan ini sudah tidak berlaku. Isi email baru lagi." });
    return sendOperationResult(response, await requestEmailChange(pool, sendMail, workspaceId(response), email));
  });

  api.post("/account/email/confirm", limitRequests(60), async (request, response) => {
    const answer = parseCodeAnswer(request.body ?? {});
    if (typeof answer === "string") return refuse(response, answer);
    const bakeryId = workspaceId(response);
    const result = await confirmEmailChange(pool, bakeryId, answer, addressGroup(request.ip));
    if (!("previousEmail" in result)) return sendOperationResult(response, result);
    const { email, previousEmail } = result;
    await recordQuietly(pool, request, bakeryId, { kind: "account", summary: "Mengganti email", changes: [{ label: "Email", before: previousEmail, after: email }] });
    sendMail({ to: previousEmail, ...emailChangedMail() }).catch((error) => console.error("PorsiPas email:", error));
    return response.json({ email });
  });
}
