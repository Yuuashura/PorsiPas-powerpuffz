import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import type { Pool } from "pg";
import type { Session } from "../shared/workspace";
import { hashPassword } from "../server/access/credentials";
import type { Mail } from "../server/mailer";
import { apiClient, expectStatus, refusal, signInSuperadmin, withBakery, type Api } from "./harness";

const currentPassword = "kata-sandi-sekarang";
const oldEmail = "bakery@example.test";

async function usePassword(pool: Pool) {
  await pool.query("UPDATE workspace_accounts SET password_hash = $1", [await hashPassword(currentPassword)]);
}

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
    const { rowCount } = await pool.query(
      "SELECT 1 FROM account_activity JOIN workspace_accounts USING (bakery_id) WHERE email = $1 AND summary = 'Masuk'", [account.email]);
    assert.equal(rowCount, 0, "the owner does not read that someone got in");
  } finally {
    change.release();
  }
}));

/** Enters the code that went to the current address. Its token is the proof the next step asks for. */
async function proveCurrentEmail(api: Api, mailbox: Mail[]): Promise<string> {
  const { token } = await (await expectStatus(api, "/account/email/current", 202, {})).json();
  await expectStatus(api, "/account/email/current/confirm", 200, { token, code: codeIn(mailbox.at(-1)) });
  return token;
}

const otherThan = (code: string) => code === "000000" ? "000001" : "000000";

test("an email changes after both addresses are proven and the old one is told", () => withBakery(async ({ api, base, pool, mailbox }) => {
  await usePassword(pool);
  const email = "baru@example.test";
  assert.equal((await refusal(await expectStatus(api, "/account/email", 400, { email }))).field, "proof");
  const { token: proof, email: askedAt } = await (await expectStatus(api, "/account/email/current", 202, {})).json();
  assert.deepEqual([mailbox.length, mailbox[0].to, askedAt], [1, oldEmail, oldEmail]);
  await expectStatus(api, "/account/email/current/confirm", 400, { token: proof, code: otherThan(codeIn(mailbox[0])) });
  assert.equal((await refusal(await expectStatus(api, "/account/email", 400, { email, proof }))).field, "proof");
  await expectStatus(api, "/account/email/current/confirm", 200, { token: proof, code: codeIn(mailbox[0]) });

  await expectStatus(api, "/account/email", 400, { email: "bukan-email", proof });
  assert.equal((await refusal(await expectStatus(api, "/account/email", 400, { email: oldEmail, proof }))).field, "email");
  const { token } = await (await expectStatus(api, "/account/email", 202, { email: " BARU@example.test ", proof })).json();
  assert.deepEqual([mailbox.length, mailbox[1].to], [2, email]);
  assert.equal((await api.get<{ email: string }>("/session")).email, oldEmail);

  await expectStatus(api, "/account/email/confirm", 400, { token, code: otherThan(codeIn(mailbox[1])) });
  await expectStatus(api, "/account/email/confirm", 200, { token, code: codeIn(mailbox[1]) });
  assert.equal((await api.get<{ email: string }>("/session")).email, email);
  assert.deepEqual([mailbox[2].to, codeIn(mailbox[2])], [oldEmail, ""]);
  await expectStatus(apiClient(base, ""), "/session/login", 401, { identifier: oldEmail, password: currentPassword });
  await expectStatus(apiClient(base, ""), "/session/login", 200, { identifier: email, password: currentPassword });
}));

test("a code for one step does not open the other", () => withBakery(async ({ api, mailbox }) => {
  const proof = await proveCurrentEmail(api, mailbox);
  await expectStatus(api, "/account/email/confirm", 400, { token: proof, code: codeIn(mailbox[0]) });
  const { token } = await (await expectStatus(api, "/account/email", 202, { email: "baru@example.test", proof })).json();
  await expectStatus(api, "/account/email/current/confirm", 400, { token, code: codeIn(mailbox[1]) });
  await expectStatus(api, "/account/email", 400, { email: "lain@example.test", proof: token });
  assert.equal((await api.get<{ email: string }>("/session")).email, oldEmail);
}));

test("the proof of the current email lasts ten minutes, also when its code is entered again", () => withBakery(async ({ api, pool, mailbox }) => {
  const proof = await proveCurrentEmail(api, mailbox);
  await pool.query("UPDATE pending_email_changes SET proven_at = now() - interval '11 minutes'");
  await expectStatus(api, "/account/email/current/confirm", 200, { token: proof, code: codeIn(mailbox[0]) });
  assert.equal((await refusal(await expectStatus(api, "/account/email", 400, { email: "baru@example.test", proof }))).field, "proof");
  assert.equal(mailbox.length, 1);
}));

test("a changed email ends every other change that was started with the old one", () => withBakery(async ({ api, mailbox }) => {
  const proof = await proveCurrentEmail(api, mailbox);
  const first = await (await expectStatus(api, "/account/email", 202, { email: "satu@example.test", proof })).json();
  const second = await (await expectStatus(api, "/account/email", 202, { email: "dua@example.test", proof })).json();
  await expectStatus(api, "/account/email/confirm", 200, { token: second.token, code: codeIn(mailbox[2]) });
  await expectStatus(api, "/account/email/confirm", 400, { token: first.token, code: codeIn(mailbox[1]) });
  await expectStatus(api, "/account/email/resend", 404, { token: first.token });
  await expectStatus(api, "/account/email", 400, { email: "tiga@example.test", proof });
  assert.equal((await api.get<{ email: string }>("/session")).email, "dua@example.test");
}));

test("an email change that another one overtakes is refused and tells nobody", () => withBakery(async ({ api, pool, mailbox }) => {
  const proof = await proveCurrentEmail(api, mailbox);
  const { token } = await (await expectStatus(api, "/account/email", 202, { email: "baru@example.test", proof })).json();
  const faster = await pool.connect();
  try {
    await faster.query("BEGIN");
    await faster.query("UPDATE workspace_accounts SET email = 'pindah@example.test' WHERE email = $1", [oldEmail]);
    const { rows: [{ pid }] } = await faster.query("SELECT pg_backend_pid() AS pid");
    const confirmation = api.request("/account/email/confirm", { token, code: codeIn(mailbox[1]) });
    const waiting = async () => (await pool.query("SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))", [pid])).rowCount;
    for (let waited = 0; !await waiting() && waited < 3000; waited += 20) await setTimeout(20);
    await faster.query("COMMIT");
    assert.equal((await confirmation).status, 409);
  } finally {
    faster.release();
  }
  assert.equal((await api.get<{ email: string }>("/session")).email, "pindah@example.test");
  assert.equal(mailbox.length, 2);
}));

test("a registered email cannot be taken over and its owner gets a notice", () => withBakery(async ({ api, base, pool, mailbox }) => {
  await expectStatus(await signInSuperadmin(pool, base), "/accounts", 201, { name: "Toko Lain", email: "lain@example.test", password: "kata-sandi-lain" });
  const proof = await proveCurrentEmail(api, mailbox);
  for (const email of ["lain@example.test", "superadmin@example.test"]) {
    await expectStatus(api, "/account/email", 202, { email, proof });
    assert.deepEqual([mailbox.at(-1)?.to, codeIn(mailbox.at(-1))], [email, ""]);
  }
}));

test("an email change belongs to the bakery that asked for it and can be sent again", () => withBakery(async ({ api, base, pool, mailbox }) => {
  await expectStatus(await signInSuperadmin(pool, base), "/accounts", 201, { name: "Toko Lain", email: "lain@example.test", password: "kata-sandi-lain" });
  const login = await expectStatus(apiClient(base, ""), "/session/login", 200, { identifier: "lain@example.test", password: "kata-sandi-lain" });
  const other = apiClient(base, login.headers.getSetCookie()[0].split(";")[0]);
  const { token: proof } = await (await expectStatus(api, "/account/email/current", 202, {})).json();
  await expectStatus(other, "/account/email/current/confirm", 400, { token: proof, code: codeIn(mailbox[0]) });
  await expectStatus(api, "/account/email/current", 429, {});
  await expectStatus(api, "/account/email/current/confirm", 200, { token: proof, code: codeIn(mailbox[0]) });
  await expectStatus(other, "/account/email", 400, { email: "baru@example.test", proof });

  const { token } = await (await expectStatus(api, "/account/email", 202, { email: "baru@example.test", proof })).json();
  await expectStatus(other, "/account/email/confirm", 400, { token, code: codeIn(mailbox[1]) });
  await expectStatus(other, "/account/email/resend", 404, { token });
  await expectStatus(api, "/account/email/resend", 429, { token });
  await pool.query("UPDATE email_codes SET created_at = created_at - interval '2 minutes'");
  const resent = await (await expectStatus(api, "/account/email/resend", 202, { token })).json();
  await expectStatus(api, "/account/email/confirm", 200, { token: resent.token, code: codeIn(mailbox[2]) });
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
