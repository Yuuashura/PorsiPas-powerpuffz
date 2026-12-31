import type { Request, Response, Router } from "express";
import type { Pool } from "pg";
import { PASSWORD_MAX_LENGTH } from "../../shared/accounts";
import { recordQuietly } from "../activity/activity-log";
import { refuse, sendOperationResult } from "../http";
import type { SendMail } from "../mailer";
import { addressGroup, limitRequests, refuseUntil } from "../request-limit";
import { findAccount, type Account } from "./account-store";
import { describeBan, signInBan } from "./code-failures";
import { normalizeAccountEmail, normalizeUsername, verifyPassword } from "./credentials";
import { findUnverified, resumeRegistration, type PendingAccount } from "./registration";
import { beginSession, endSession, readSession } from "./sessions";
import type { SignInFailures } from "./sign-in-failures";

/** The sign-in form shows a refusal of this field as a notice with a countdown. */
const attempts = "attempts";

function parseSignIn({ identifier, password }: { identifier?: unknown; password?: unknown }) {
  const name = normalizeAccountEmail(identifier) ?? normalizeUsername(identifier);
  return name && typeof password === "string" && password.length <= PASSWORD_MAX_LENGTH ? { name, password } : null;
}

async function openSession(pool: Pool, request: Request, response: Response, { active, bakeryId, email, passwordHash }: Account) {
  if (!active) return response.status(403).json({ message: "Akun ini dinonaktifkan. Hubungi admin PorsiPas." });
  if (!bakeryId) return beginSession(pool, request, response, { superadminEmail: email });
  const ban = await signInBan(pool, email, addressGroup(request.ip));
  if (ban) return sendOperationResult(response, { ...describeBan(ban), field: attempts });
  return beginSession(pool, request, response, { bakeryId, verifiedHash: passwordHash },
    () => recordQuietly(pool, request, bakeryId, { kind: "sign-in", summary: "Masuk" }));
}

async function answerUnverified(pool: Pool, sendMail: SendMail, response: Response, pending: PendingAccount) {
  const result = await resumeRegistration(pool, sendMail, pending);
  return sendOperationResult(response, "retryAfter" in result && result.retryAfter ? { ...describeBan(result.retryAfter), field: attempts } : result);
}

export function mountSignIn(api: Router, pool: Pool, sendMail: SendMail, failures: SignInFailures) {
  function refusePassword(request: Request, response: Response, name: string, account?: Account) {
    if (account?.bakeryId) void recordQuietly(pool, request, account.bakeryId, { kind: "sign-in", summary: "Percobaan masuk gagal, kata sandi salah" });
    const wait = failures.waitSeconds(request, name);
    if (wait) return refuseUntil(response, wait, attempts);
    return response.status(401).json({ message: "Email, username, atau kata sandi tidak sesuai." });
  }

  api.get("/session", async (request, response) => { response.json(await readSession(pool, request)); });
  // Higher than the limit per account, so guesses at one account do not stop the others on the same network.
  api.post("/session/login", limitRequests(100, attempts), async (request, response) => {
    const submitted = parseSignIn(request.body ?? {});
    if (!submitted) return refuse(response, "Isi email atau username dan kata sandi yang valid.");
    const { name, password } = submitted;
    const locked = failures.waitSeconds(request, name);
    if (locked) return refuseUntil(response, locked, attempts);
    // Count before the slow password check, so parallel guesses cannot pass the limit together.
    failures.add(request, name);

    const account = await findAccount(pool, name);
    if (await verifyPassword(password, account?.passwordHash) && account) {
      failures.clear(request, name);
      return openSession(pool, request, response, account);
    }
    const unverified = await findUnverified(pool, name, password);
    if (unverified) {
      // Anyone can register a foreign address, so this must not reset the guesses at the account behind it.
      if (!account) failures.clear(request, name);
      return answerUnverified(pool, sendMail, response, unverified);
    }
    return refusePassword(request, response, name, account);
  });
  api.post("/session/logout", (request, response) => endSession(pool, request, response));
}
