import { Router, type Request, type RequestHandler, type Response } from "express";
import type { Pool } from "pg";
import type { BakeryAccount } from "../../shared/accounts";
import { bakeryNameProblem, newPasswordProblem } from "../../shared/field-rules";
import { recordQuietly } from "../activity/activity-log";
import { bakeryName } from "../bakery-profile";
import { withTransaction } from "../database";
import { refuse, sendOperationResult } from "../http";
import { sendPage } from "../paging";
import {
  accountsQuery, changePassword, describeDuplicate, emailTaken, findAccount, insertAccount, setAccountActive,
} from "./account-store";
import { hashPassword, isNewPassword, parseNewCredentials, type Credentials } from "./credentials";
import { currentSession } from "./sessions";

const requireSuperadmin: RequestHandler = (_request, response, next) => {
  if (currentSession(response).role === "superadmin") return next();
  response.status(403).json({ message: "Hanya superadmin yang dapat mengelola akun bakery." });
};

async function createAccount(pool: Pool, name: string, { email, password }: Credentials) {
  if (await findAccount(pool, email)) return emailTaken;
  const passwordHash = await hashPassword(password);
  try {
    await withTransaction(pool, (client) => insertAccount(client, { bakeryName: name, email, username: null, passwordHash }));
  } catch (error) {
    const duplicate = describeDuplicate(error);
    if (duplicate) return duplicate;
    throw error;
  }
  return { status: 201, email };
}

export function mountAccounts(api: Router, pool: Pool) {
  const accounts = Router();

  async function sendAccountChange(request: Request<{ bakeryId: string }>, response: Response, result: { status: number }, summary: string) {
    if (result.status === 200) await recordQuietly(pool, null, request.params.bakeryId, { kind: "account", summary });
    return sendOperationResult(response, result);
  }

  accounts.use(requireSuperadmin);
  accounts.get("/", async (request, response) => {
    const { search = "" } = request.query;
    if (typeof search !== "string") return refuse(response, "Kata pencarian tidak valid.");
    return sendPage<BakeryAccount>(request, response, pool, accountsQuery, [search.trim()]);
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
  accounts.put("/:bakeryId/active", async (request, response) => {
    const active: unknown = request.body?.active;
    if (typeof active !== "boolean") return refuse(response, "Pilih status akun aktif atau nonaktif.");
    return sendAccountChange(request, response, await setAccountActive(pool, request.params.bakeryId, active),
      active ? "Admin mengaktifkan akun" : "Admin menonaktifkan akun");
  });
  api.use("/accounts", accounts);
}
