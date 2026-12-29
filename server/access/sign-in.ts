import type { Router } from "express";
import type { Pool } from "pg";
import { PASSWORD_MAX_LENGTH } from "../../shared/accounts";
import { refuse } from "../http";
import { limitRequests } from "../request-limit";
import { findAccount } from "./account-store";
import { normalizeAccountEmail, normalizeUsername, verifyPassword } from "./credentials";
import { beginSession, endSession, readSession } from "./sessions";

function parseSignIn({ identifier, password }: { identifier?: unknown; password?: unknown }) {
  const name = normalizeAccountEmail(identifier) ?? normalizeUsername(identifier);
  return name && typeof password === "string" && password.length <= PASSWORD_MAX_LENGTH ? { name, password } : null;
}

async function findSignedInAccount(pool: Pool, { name, password }: { name: string; password: string }) {
  const account = await findAccount(pool, name);
  return await verifyPassword(password, account?.passwordHash) ? account : undefined;
}

export function mountSignIn(api: Router, pool: Pool) {
  api.get("/session", async (request, response) => { response.json(await readSession(pool, request)); });
  api.post("/session/login", limitRequests(30), async (request, response) => {
    const submitted = parseSignIn(request.body ?? {});
    if (!submitted) return refuse(response, "Isi email atau username dan kata sandi yang valid.");
    const account = await findSignedInAccount(pool, submitted);
    if (!account) return response.status(401).json({ message: "Email, username, atau kata sandi tidak sesuai." });
    const { active, bakeryId, email } = account;
    if (!active) return response.status(403).json({ message: "Akun ini dinonaktifkan. Hubungi admin PorsiPas." });
    return beginSession(pool, request, response, bakeryId ? { bakeryId } : { superadminEmail: email });
  });
  api.post("/session/logout", (request, response) => endSession(pool, request, response));
}
