import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import type { Pool } from "pg";
import type { Session } from "../shared/workspace";
import { hashPassword } from "../server/access/credentials";
import type { Mail } from "../server/mailer";
import { apiClient, expectStatus, signInSuperadmin, withBakery, type Api } from "./harness";

const currentPassword = "kata-sandi-sekarang";
const oldEmail = "bakery@example.test";

async function usePassword(pool: Pool) {
  await pool.query("UPDATE workspace_accounts SET password_hash = $1", [await hashPassword(currentPassword)]);
}

const refusal = async (response: Response) => { const { field, message } = await response.json(); return { field, message }; };
const codeIn = (mail: Mail | undefined) => /\b\d{6}\b/.exec(mail?.subject ?? "")?.[0] ?? "";
const username = async (api: Api) => { const session = await api.get<Session>("/session"); return session.role === "bakery" ? session.username : null; };

test("a username changes only with the password and when nobody else uses it", () => withBakery(async ({ api, base, pool }) => {
  await usePassword(pool);
  await expectStatus(await signInSuperadmin(pool, base), "/accounts", 201, { name: "Toko Lain", email: "lain@example.test", password: "kata-sandi-lain" });
  await pool.query("UPDATE workspace_accounts SET username = 'toko.lain' WHERE email = 'lain@example.test'");

  await expectStatus(apiClient(base, ""), "/account/username", 401, { username: "roti.kami", currentPassword }, "PUT");
  await expectStatus(api, "/account/username", 400, { username: "a", currentPassword }, "PUT");
  const wrong = await refusal(await expectStatus(api, "/account/username", 400, { username: "roti.kami", currentPassword: "salah" }, "PUT"));
  assert.equal(wrong.field, "currentPassword");
  const taken = await refusal(await expectStatus(api, "/account/username", 409, { username: "TOKO.LAIN", currentPassword }, "PUT"));
  assert.equal(taken.field, "username");
  assert.equal(await username(api), null);

  await expectStatus(api, "/account/username", 200, { username: " Roti.Kami ", currentPassword }, "PUT");
  assert.equal(await username(api), "roti.kami");
  await expectStatus(api, "/account/username", 400, { username: "roti.kami", currentPassword }, "PUT");
  await expectStatus(apiClient(base, ""), "/session/login", 200, { identifier: "roti.kami", password: currentPassword });
}));

test("a new password ends every other session and keeps this device signed in", () => withBakery(async ({ api, base, pool }) => {
  await usePassword(pool);
  await expectStatus(api, "/account/password", 400, { password: "pendek", currentPassword }, "PUT");
  await expectStatus(api, "/account/password", 400, { password: "kata-sandi-baru", currentPassword: "salah" }, "PUT");
  const changed = await expectStatus(api, "/account/password", 200, { password: "kata-sandi-baru", currentPassword }, "PUT");
  await expectStatus(api, "/profile", 401);
  await expectStatus(apiClient(base, changed.headers.getSetCookie()[0].split(";")[0]), "/profile", 200);
  await expectStatus(apiClient(base, ""), "/session/login", 401, { identifier: oldEmail, password: currentPassword });
  await expectStatus(apiClient(base, ""), "/session/login", 200, { identifier: oldEmail, password: "kata-sandi-baru" });
}));

test("a login that overlaps a password change does not open the account with the old password", () => withBakery(async ({ base, pool }) => {
  const account = { name: "Toko Ganti", email: "ganti@example.test", password: "kata-sandi-lama" };
  await expectStatus(await signInSuperadmin(pool, base), "/accounts", 201, account);
  const newHash = await hashPassword("kata-sandi-baru");
  const change = await pool.connect();
  try {
    await change.query("BEGIN");
    await change.query("UPDATE workspace_accounts SET password_hash = $1 WHERE email = $2", [newHash, account.email]);
    const login = apiClient(base, "").request("/session/login", { identifier: account.email, password: account.password });
    const answeredEarly = await Promise.race([login.then(() => true), setTimeout(400, false)]);
    assert.equal(answeredEarly, false, "the login waits for the change");
    await change.query("COMMIT");
    assert.equal((await login).status, 401);
  } finally {
    change.release();
  }
}));

test("an email changes after the new address is proven and the old one is told", () => withBakery(async ({ api, base, pool, mailbox }) => {
  await usePassword(pool);
  const email = "baru@example.test";
  await expectStatus(api, "/account/email", 400, { email: "bukan-email", currentPassword });
  assert.equal((await refusal(await expectStatus(api, "/account/email", 400, { email: oldEmail, currentPassword }))).field, "email");
  const { token } = await (await expectStatus(api, "/account/email", 202, { email: " BARU@example.test ", currentPassword })).json();
  assert.equal(mailbox[0].to, email);
  assert.equal((await api.get<{ email: string }>("/session")).email, oldEmail);

  await expectStatus(api, "/account/email/confirm", 400, { token, code: "000000" === codeIn(mailbox[0]) ? "000001" : "000000" });
  await expectStatus(api, "/account/email/confirm", 200, { token, code: codeIn(mailbox[0]) });
  assert.equal((await api.get<{ email: string }>("/session")).email, email);
  assert.deepEqual([mailbox[1].to, codeIn(mailbox[1])], [oldEmail, ""]);
  await expectStatus(apiClient(base, ""), "/session/login", 401, { identifier: oldEmail, password: currentPassword });
  await expectStatus(apiClient(base, ""), "/session/login", 200, { identifier: email, password: currentPassword });
}));

test("a registered email cannot be taken over and its owner gets a notice", () => withBakery(async ({ api, base, pool, mailbox }) => {
  await usePassword(pool);
  await expectStatus(await signInSuperadmin(pool, base), "/accounts", 201, { name: "Toko Lain", email: "lain@example.test", password: "kata-sandi-lain" });
  for (const email of ["lain@example.test", "superadmin@example.test"]) {
    await expectStatus(api, "/account/email", 202, { email, currentPassword });
    assert.deepEqual([mailbox.at(-1)?.to, codeIn(mailbox.at(-1))], [email, ""]);
  }
}));

test("an email change belongs to the bakery that asked for it and can be sent again", () => withBakery(async ({ api, base, pool, mailbox }) => {
  await usePassword(pool);
  await expectStatus(await signInSuperadmin(pool, base), "/accounts", 201, { name: "Toko Lain", email: "lain@example.test", password: "kata-sandi-lain" });
  const login = await expectStatus(apiClient(base, ""), "/session/login", 200, { identifier: "lain@example.test", password: "kata-sandi-lain" });
  const other = apiClient(base, login.headers.getSetCookie()[0].split(";")[0]);
  const { token } = await (await expectStatus(api, "/account/email", 202, { email: "baru@example.test", currentPassword })).json();
  await expectStatus(other, "/account/email/confirm", 400, { token, code: codeIn(mailbox[0]) });
  await expectStatus(other, "/account/email/resend", 404, { token });
  await expectStatus(api, "/account/email/resend", 429, { token });
  await pool.query("UPDATE email_codes SET created_at = created_at - interval '2 minutes'");
  const resent = await (await expectStatus(api, "/account/email/resend", 202, { token })).json();
  await expectStatus(api, "/account/email/confirm", 200, { token: resent.token, code: codeIn(mailbox[1]) });
}));

test("guessing the current password from an open screen is limited", () => withBakery(async ({ api, pool }) => {
  await usePassword(pool);
  const guess = { username: "roti.kami", currentPassword: "salah" };
  for (let tries = 0; tries < 30; tries += 1) {
    assert.equal((await refusal(await expectStatus(api, "/account/username", 400, guess, "PUT"))).message, "Kata sandi sekarang tidak sesuai.");
  }
  assert.match((await refusal(await expectStatus(api, "/account/username", 400, { ...guess, currentPassword }, "PUT"))).message, /Terlalu banyak percobaan/);
  assert.equal(await username(api), null);
}));
