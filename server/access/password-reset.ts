import type { Router } from "express";
import type { Pool, PoolClient } from "pg";
import { emailProblem, newPasswordProblem } from "../../shared/field-rules";
import { withTransaction } from "../database";
import { refuse, sendOperationResult } from "../http";
import type { SendMail } from "../mailer";
import { limitRequests } from "../request-limit";
import { passwordCodeMail } from "./account-mail";
import { changePassword, findAccount } from "./account-store";
import { hashPassword, isNewPassword, normalizeAccountEmail } from "./credentials";
import { discardCodes, issueCode, parseCodeAnswer, redeemCode, wrongCode, type CodeAnswer } from "./email-codes";

/** The superadmin password comes from .env, so only active bakery accounts can be recovered by email. */
async function findRecoverableBakery(database: Pool | PoolClient, email: string) {
  const account = await findAccount(database, email);
  return account?.active ? account.bakeryId : null;
}

async function deliverCode(pool: Pool, sendMail: SendMail, email: string, code: string) {
  if (await findRecoverableBakery(pool, email)) await sendMail({ to: email, ...passwordCodeMail(code) });
}

async function requestReset(pool: Pool, sendMail: SendMail, email: string) {
  const issued = await withTransaction(pool, (client) => issueCode(client, "password-reset", email));
  if (!("code" in issued)) return issued;
  // Answer before the mail is sent. Waiting for it would show which addresses have an account.
  deliverCode(pool, sendMail, email, issued.code).catch((error) => console.error("PorsiPas email:", error));
  return { status: 202, token: issued.token };
}

async function replacePassword(client: PoolClient, answer: CodeAnswer, passwordHash: string) {
  const email = await redeemCode(client, "password-reset", answer);
  const bakeryId = email && await findRecoverableBakery(client, email);
  if (!bakeryId) return wrongCode;
  await discardCodes(client, "password-reset", email);
  return changePassword(client, bakeryId, passwordHash);
}

export function mountPasswordReset(api: Router, pool: Pool, sendMail: SendMail) {
  api.post("/password-reset", limitRequests(10), async (request, response) => {
    const email = normalizeAccountEmail(request.body?.email);
    if (!email) return refuse(response, emailProblem(request.body?.email));
    return sendOperationResult(response, await requestReset(pool, sendMail, email));
  });
  api.post("/password-reset/confirm", limitRequests(30), async (request, response) => {
    const answer = parseCodeAnswer(request.body ?? {});
    if (typeof answer === "string") return refuse(response, answer);
    const password: unknown = request.body?.password;
    if (!isNewPassword(password)) return refuse(response, newPasswordProblem(password));
    const passwordHash = await hashPassword(password);
    return sendOperationResult(response, await withTransaction(pool, (client) => replacePassword(client, answer, passwordHash)));
  });
}
