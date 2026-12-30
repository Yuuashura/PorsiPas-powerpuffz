import { Router, type Request, type Response } from "express";
import type { Pool } from "pg";
import type { BakeryAccount } from "../../shared/accounts";
import { bakeryNameProblem, emailProblem, newPasswordProblem } from "../../shared/field-rules";
import { recordQuietly } from "../activity/activity-log";
import { bakeryName } from "../bakery-profile";
import { withTransaction } from "../database";
import { refuse, sendOperationResult } from "../http";
import type { SendMail } from "../mailer";
import { sendPage } from "../paging";
import { emailAssignedMail, emailChangedMail } from "./account-mail";
import {
  accountsQuery, changePassword, describeDuplicate, emailTaken, findAccount, insertAccount, setAccountActive,
} from "./account-store";
import { lockAddress } from "./code-failures";
import { hashPassword, isNewPassword, normalizeAccountEmail, parseNewCredentials, type Credentials } from "./credentials";
import { replaceEmail } from "./email-change";
import { requireSuperadmin } from "./sessions";

async function createAccount(pool: Pool, name: string, { email, password }: Credentials) {
  if (await findAccount(pool, email)) return emailTaken;
  const passwordHash = await hashPassword(password);
  try {
    await withTransaction(pool, (client) => insertAccount(client, { bakeryName: name, email, username: null, passwordHash }));
  } catch (error) {
    return describeDuplicate(error);
  }
  return { status: 201, email };
}

/** For an owner who can no longer open the old mailbox. Both addresses are told, and the admin hears it when a mail did not leave. */
async function moveAccount(pool: Pool, sendMail: SendMail, bakeryId: string, email: string) {
  const moved = await withTransaction(pool, async (client) => {
    await lockAddress(client, email);
    return replaceEmail(client, bakeryId, email);
  });
  if (!("previousEmail" in moved)) return moved;
  const mails = await Promise.allSettled([sendMail({ to: moved.previousEmail, ...emailChangedMail() }), sendMail({ to: email, ...emailAssignedMail() })]);
  const failed = mails.filter((mail) => mail.status === "rejected");
  for (const { reason } of failed) console.error("PorsiPas email:", reason);
  return { ...moved, notified: failed.length === 0 };
}

export function mountAccounts(api: Router, pool: Pool, sendMail: SendMail) {
  const accounts = Router();

  async function sendAccountChange(request: Request<{ bakeryId: string }>, response: Response, result: { status: number }, summary: string) {
    if (result.status === 200) await recordQuietly(pool, null, request.params.bakeryId, { kind: "account", summary });
    return sendOperationResult(response, result);
  }

  accounts.use(requireSuperadmin);
  accounts.get("/", async (request, response) => {
    const { search = "" } = request.query;
    if (typeof search !== "string") return refuse(response, "Kata pencarian tidak valid.");
    return sendPage<BakeryAccount>(request, response, pool, { text: accountsQuery, values: [search.trim()] });
  });
  accounts.post("/", async (request, response) => {
    const name = bakeryName(request.body?.name);
    if (!name) return refuse(response, bakeryNameProblem(request.body?.name));
    const credentials = parseNewCredentials(request.body ?? {});
    if (typeof credentials === "string") return refuse(response, credentials);
    return sendOperationResult(response, await createAccount(pool, name, credentials));
  });
  accounts.put("/:bakeryId/password", async (request, response) => {
    const password: unknown = request.body?.password;
    if (!isNewPassword(password)) return refuse(response, newPasswordProblem(password));
    return sendAccountChange(request, response, await changePassword(pool, request.params.bakeryId, await hashPassword(password)),
      "Admin mengganti kata sandi");
  });
  accounts.put("/:bakeryId/email", async (request, response) => {
    const email = normalizeAccountEmail(request.body?.email);
    if (!email) return refuse(response, emailProblem(request.body?.email));
    const { bakeryId } = request.params;
    const result = await moveAccount(pool, sendMail, bakeryId, email);
    if (!("previousEmail" in result)) return sendOperationResult(response, { ...result, field: "email" });
    await recordQuietly(pool, null, bakeryId, { kind: "account", summary: "Admin mengganti email", changes: [{ label: "Email", before: result.previousEmail, after: email }] });
    return response.json({ email, notified: result.notified });
  });
  accounts.put("/:bakeryId/active", async (request, response) => {
    const active: unknown = request.body?.active;
    if (typeof active !== "boolean") return refuse(response, "Pilih status akun aktif atau nonaktif.");
    return sendAccountChange(request, response, await setAccountActive(pool, request.params.bakeryId, active),
      active ? "Admin mengaktifkan akun" : "Admin menonaktifkan akun");
  });
  api.use("/accounts", accounts);
}
