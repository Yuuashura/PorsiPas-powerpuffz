import type { Request, Response, Router } from "express";
import type { Pool } from "pg";
import { newPasswordProblem, usernameProblem } from "../../shared/field-rules";
import { recordQuietly } from "../activity/activity-log";
import { refuse, sendOperationResult } from "../http";
import { workspaceId } from "../session-context";
import { changePassword, describeDuplicate, findAccount, findBakeryAccount, usernameTaken } from "./account-store";
import { hashPassword, isNewPassword, normalizeUsername, verifyPassword } from "./credentials";
import { beginSession } from "./sessions";
import type { SignInFailures } from "./sign-in-failures";

async function changeUsername(pool: Pool, bakeryId: string, username: string) {
  // The username of the superadmin does not exist, so only other bakeries can hold it.
  const holder = await findAccount(pool, username);
  if (holder) return holder.bakeryId === bakeryId ? { status: 400, field: "username", message: "Ini sudah menjadi usernamemu." } : usernameTaken;
  try {
    await pool.query("UPDATE workspace_accounts SET username = $2 WHERE bakery_id = $1", [bakeryId, username]);
  } catch (error) {
    return describeDuplicate(error);
  }
  return { status: 200 };
}

type PasswordCheck = (request: Request, response: Response) => Promise<boolean>;

/** An open screen in the shop must not be enough to take the account over, so a new username or password asks for the current password. */
function askCurrentPassword(pool: Pool, failures: SignInFailures): PasswordCheck {
  return async (request, response) => {
    const bakeryId = workspaceId(response);
    const refuseChange = (message: string) => {
      sendOperationResult(response, { status: 400, field: "currentPassword", message });
      return false;
    };
    const name = `akun ${bakeryId}`;
    const wait = failures.waitSeconds(request, name);
    if (wait) return refuseChange(`Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(wait / 60)} menit.`);
    failures.add(request, name);
    const password: unknown = request.body?.currentPassword;
    const account = await findBakeryAccount(pool, bakeryId);
    if (typeof password !== "string" || !await verifyPassword(password, account?.passwordHash)) {
      return refuseChange("Kata sandi sekarang tidak sesuai.");
    }
    failures.clear(request, name);
    return true;
  };
}

export function mountAccountSettings(api: Router, pool: Pool, failures: SignInFailures) {
  const checkPassword = askCurrentPassword(pool, failures);

  api.put("/account/username", async (request, response) => {
    const username = normalizeUsername(request.body?.username);
    if (!username) return refuse(response, usernameProblem(request.body?.username));
    if (!await checkPassword(request, response)) return;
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
    if (!await checkPassword(request, response)) return;
    const bakeryId = workspaceId(response);
    await changePassword(pool, bakeryId, await hashPassword(password));
    await recordQuietly(pool, request, bakeryId, { kind: "account", summary: "Mengganti kata sandi" });
    // Every session ended with the old password. This device continues with a new one.
    return beginSession(pool, request, response, { bakeryId });
  });
}
