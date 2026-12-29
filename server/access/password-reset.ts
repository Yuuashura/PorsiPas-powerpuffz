import type { Router } from "express";
import type { Pool, PoolClient } from "pg";
import { emailProblem, newPasswordProblem } from "../../shared/field-rules";
import { recordQuietly } from "../activity/activity-log";
import { withTransaction } from "../database";
import { refuse, sendOperationResult } from "../http";
import type { SendMail } from "../mailer";
import { addressGroup, limitRequests } from "../request-limit";
import { passwordCodeMail } from "./account-mail";
import { changePassword, findAccount } from "./account-store";
import { hashPassword, isNewPassword, normalizeAccountEmail } from "./credentials";
import { discardCodes, issueCode, parseCodeAnswer, redeemCode, wrongCode, type CodeAnswer } from "./email-codes";
import type { SignInFailures } from "./sign-in-failures";

/** The superadmin password comes from .env, so only active bakery accounts can be recovered by email. */
async function findRecoverable(database: Pool | PoolClient, email: string) {
  const account = await findAccount(database, email);
  return account?.active && account.bakeryId ? { email, username: account.username, bakeryId: account.bakeryId } : null;
}

async function deliverCode(pool: Pool, sendMail: SendMail, email: string, code: string) {
  if (await findRecoverable(pool, email)) await sendMail({ to: email, ...passwordCodeMail(code) });
}

async function requestReset(pool: Pool, sendMail: SendMail, email: string) {
  const issued = await withTransaction(pool, (client) => issueCode(client, "password-reset", email));
  if (!("code" in issued)) return issued;
  // Answer before the mail is sent. Waiting for it would show which addresses have an account.
  deliverCode(pool, sendMail, email, issued.code).catch((error) => console.error("PorsiPas email:", error));
  return { status: 202, token: issued.token };
}

/** Returns the account whose password was replaced, or why the code is refused. */
async function replacePassword(client: PoolClient, answer: CodeAnswer, passwordHash: string, visitor: string) {
  const proven = await redeemCode(client, "password-reset", answer, visitor);
  if (!("email" in proven)) return proven;
  const account = await findRecoverable(client, proven.email);
  if (!account) return wrongCode;
  await discardCodes(client, "password-reset", account.email);
  await changePassword(client, account.bakeryId, passwordHash);
  return account;
}

export function mountPasswordReset(api: Router, pool: Pool, sendMail: SendMail, failures: SignInFailures) {
  api.post("/password-reset", limitRequests(10), async (request, response) => {
    const email = normalizeAccountEmail(request.body?.email);
    if (!email) return refuse(response, emailProblem(request.body?.email));
    return sendOperationResult(response, await requestReset(pool, sendMail, email));
  });
  api.post("/password-reset/confirm", limitRequests(60), async (request, response) => {
    const answer = parseCodeAnswer(request.body ?? {});
    if (typeof answer === "string") return refuse(response, answer);
    const password: unknown = request.body?.password;
    if (!isNewPassword(password)) return refuse(response, newPasswordProblem(password));
    const passwordHash = await hashPassword(password);
    const account = await withTransaction(pool, (client) => replacePassword(client, answer, passwordHash, addressGroup(request.ip)));
    if (!("bakeryId" in account)) return sendOperationResult(response, account);
    // The owner has proven the address, so earlier wrong guesses must not keep them from signing in.
    failures.clear(request, account.email);
    if (account.username) failures.clear(request, account.username);
    await recordQuietly(pool, request, account.bakeryId, { kind: "account", summary: "Mengganti kata sandi lewat email" });
    return response.json({});
  });
}
