import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import type { Pool } from "pg";
import type { PlanningCatalogData } from "../shared/catalog";
import type { BakeryProfile, Session } from "../shared/workspace";
import type { Mail } from "../server/mailer";
import { addressGroup } from "../server/request-limit";
import { apiClient, expectStatus, signIn, signInSuperadmin, withBakery } from "./harness";

const visitor = { email: "baru@example.test", username: "roti.baru", password: "kata-sandi-awal" };

function lastCode(mailbox: Mail[]) {
  const code = /\b\d{6}\b/.exec(mailbox.at(-1)?.subject ?? "")?.[0];
  assert.ok(code, "email berisi kode");
  return code;
}

/** A reset request answers before its mail is sent. */
async function waitForMail(mailbox: Mail[], count: number) {
  for (let waited = 0; mailbox.length < count && waited < 2000; waited += 20) await setTimeout(20);
  assert.equal(mailbox.length, count);
}

const wrongVersion = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, "0");
const skipWaitingTime = (pool: Pool) => pool.query("UPDATE email_codes SET created_at = created_at - interval '2 minutes'");

async function requestCode(base: string, path: string, body: object): Promise<string> {
  const { token } = await (await expectStatus(apiClient(base, ""), path, 202, body)).json();
  assert.match(token, /^[a-f0-9]{64}$/);
  return token;
}

test("a visitor registers with an emailed code and starts with an empty workspace", () => withBakery(async ({ base, pool, mailbox }) => {
  const anonymous = apiClient(base, "");
  for (const input of [{ email: "bukan-email" }, { username: "a" }, { username: "roti@baru" }, { password: "1234567" }]) {
    await expectStatus(anonymous, "/registration", 400, { ...visitor, ...input });
  }
  await expectStatus(anonymous, "/session/demo", 401, {});
  assert.equal(mailbox.length, 0);

  const token = await requestCode(base, "/registration", { ...visitor, email: " BARU@example.test ", username: "Roti.Baru" });
  const code = lastCode(mailbox);
  assert.equal(mailbox[0].to, visitor.email);
  await expectStatus(anonymous, "/session/login", 401, { identifier: visitor.email, password: visitor.password });
  await expectStatus(anonymous, "/registration/confirm", 400, { token, code: "12345" });
  await expectStatus(anonymous, "/registration/confirm", 400, { token, code: wrongVersion(code) });

  const confirmed = await expectStatus(anonymous, "/registration/confirm", 200, { token, code });
  const account = apiClient(base, confirmed.headers.getSetCookie()[0].split(";")[0]);
  const session = await account.get<Session>("/session");
  assert.ok(session.role === "bakery");
  assert.deepEqual([session.email, session.username, session.operationMode], [visitor.email, visitor.username, "planning"]);
  assert.equal((await account.get<BakeryProfile>("/profile")).name, visitor.username);
  assert.deepEqual((await account.get<PlanningCatalogData>("/catalog")).products, []);

  await expectStatus(anonymous, "/registration/confirm", 400, { token, code });
  assert.equal((await pool.query("SELECT 1 FROM pending_registrations")).rowCount, 0);
  for (const identifier of [visitor.email, visitor.username, " ROTI.BARU "]) {
    await expectStatus(anonymous, "/session/login", 200, { identifier, password: visitor.password });
  }
}));

test("registration does not reveal an existing email but reports a taken username", () => withBakery(async ({ base, pool, mailbox }) => {
  await signInSuperadmin(pool, base);
  for (const email of ["bakery@example.test", "superadmin@example.test"]) {
    await requestCode(base, "/registration", { ...visitor, email });
    assert.match(mailbox.at(-1)!.subject, /sudah terdaftar/);
    assert.doesNotMatch(mailbox.at(-1)!.text, /\d{6}/);
  }
  await pool.query("UPDATE workspace_accounts SET username = 'roti.baru' WHERE email = 'bakery@example.test'");
  const refused = await expectStatus(apiClient(base, ""), "/registration", 409, visitor);
  assert.match((await refused.json()).message, /Username sudah dipakai/);
  assert.equal(mailbox.length, 2);
}));

test("a code stops working after five wrong tries or when it expires", () => withBakery(async ({ base, pool, mailbox }) => {
  const anonymous = apiClient(base, "");
  const guessed = await requestCode(base, "/registration", visitor);
  const guessedCode = lastCode(mailbox);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await expectStatus(anonymous, "/registration/confirm", 400, { token: guessed, code: wrongVersion(guessedCode) });
  }
  await expectStatus(anonymous, "/registration/confirm", 400, { token: guessed, code: guessedCode });

  await skipWaitingTime(pool);
  const late = await requestCode(base, "/registration/resend", { token: guessed });
  await pool.query("UPDATE email_codes SET expires_at = now() - interval '1 second'");
  await expectStatus(anonymous, "/registration/confirm", 400, { token: late, code: lastCode(mailbox) });
  assert.equal((await pool.query("SELECT 1 FROM workspace_accounts WHERE email = $1", [visitor.email])).rowCount, 0);
}));

test("a resent code replaces the old one in the form and keeps the submitted account", () => withBakery(async ({ base, pool, mailbox }) => {
  const anonymous = apiClient(base, "");
  const token = await requestCode(base, "/registration", visitor);
  await expectStatus(anonymous, "/registration/resend", 429, { token });
  await skipWaitingTime(pool);
  const resent = await requestCode(base, "/registration/resend", { token });
  assert.notEqual(resent, token);
  await expectStatus(anonymous, "/registration/resend", 404, { token: "0".repeat(64) });
  await expectStatus(anonymous, "/registration/confirm", 200, { token: resent, code: lastCode(mailbox) });
  await signIn(base, visitor);
}));

test("a code only opens the registration it was sent for", () => withBakery(async ({ base, pool, mailbox }) => {
  const anonymous = apiClient(base, "");
  const intruder = await requestCode(base, "/registration", { ...visitor, username: "penyusup", password: "sandi-penyusup" });
  await skipWaitingTime(pool);
  const owner = await requestCode(base, "/registration", visitor);
  const code = lastCode(mailbox);
  await expectStatus(anonymous, "/registration/confirm", 400, { token: intruder, code });
  await expectStatus(anonymous, "/password-reset/confirm", 400, { token: owner, code, password: "kata-sandi-lain" });
  await expectStatus(anonymous, "/registration/confirm", 200, { token: owner, code });
  await expectStatus(anonymous, "/session/login", 401, { identifier: visitor.email, password: "sandi-penyusup" });
}));

test("parallel requests send one code and open one account", () => withBakery(async ({ base, pool, mailbox }) => {
  const anonymous = apiClient(base, "");
  const starts = await Promise.all([1, 2, 3].map(() => anonymous.request("/registration", visitor)));
  assert.deepEqual(starts.map(({ status }) => status).sort(), [202, 429, 429]);
  assert.equal(mailbox.length, 1);
  const { token } = await starts.find(({ status }) => status === 202)!.json();
  const answers = await Promise.all([1, 2, 3].map(() => anonymous.request("/registration/confirm", { token, code: lastCode(mailbox) })));
  assert.deepEqual(answers.map(({ status }) => status).sort(), [200, 400, 400]);
  assert.equal((await pool.query("SELECT 1 FROM bakeries WHERE name = $1", [visitor.username])).rowCount, 1);
}));

test("the first confirmed registration keeps a contested username", () => withBakery(async ({ base, pool, mailbox }) => {
  const anonymous = apiClient(base, "");
  const first = { token: await requestCode(base, "/registration", visitor), code: lastCode(mailbox) };
  const second = { token: await requestCode(base, "/registration", { ...visitor, email: "lain@example.test" }), code: lastCode(mailbox) };
  await expectStatus(anonymous, "/registration/confirm", 200, first);
  const refused = await expectStatus(anonymous, "/registration/confirm", 409, second);
  assert.match((await refused.json()).message, /Username sudah dipakai/);
  assert.equal((await pool.query("SELECT 1 FROM bakeries WHERE name = $1", [visitor.username])).rowCount, 1);
}));

test("one address receives at most five codes per hour", () => withBakery(async ({ base, pool, mailbox }) => {
  for (let sent = 0; sent < 5; sent += 1) {
    await requestCode(base, "/password-reset", { email: "bakery@example.test" });
    await skipWaitingTime(pool);
  }
  const refused = await expectStatus(apiClient(base, ""), "/password-reset", 429, { email: "bakery@example.test" });
  assert.match((await refused.json()).message, /satu jam/);
  await waitForMail(mailbox, 5);
}));

test("a password reset replaces the password and signs out only that bakery", () => withBakery(async ({ api, base, pool, mailbox }) => {
  const anonymous = apiClient(base, "");
  const registration = await requestCode(base, "/registration", visitor);
  await expectStatus(anonymous, "/registration/confirm", 200, { token: registration, code: lastCode(mailbox) });
  const account = await signIn(base, visitor);

  await expectStatus(anonymous, "/password-reset", 400, { email: "roti.baru" });
  const token = await requestCode(base, "/password-reset", { email: " BARU@example.test " });
  await waitForMail(mailbox, 2);
  const code = lastCode(mailbox);
  await expectStatus(anonymous, "/password-reset/confirm", 400, { token, code, password: "pendek" });
  await expectStatus(anonymous, "/password-reset/confirm", 400, { token, code: wrongVersion(code), password: "kata-sandi-baru" });
  await expectStatus(account, "/profile", 200);
  await expectStatus(anonymous, "/password-reset/confirm", 200, { token, code, password: "kata-sandi-baru" });

  await expectStatus(account, "/profile", 401);
  await expectStatus(api, "/profile", 200);
  await expectStatus(anonymous, "/password-reset/confirm", 400, { token, code, password: "kata-sandi-lain" });
  await expectStatus(anonymous, "/session/login", 401, { identifier: visitor.email, password: visitor.password });
  await signIn(base, { ...visitor, password: "kata-sandi-baru" });
  assert.equal((await pool.query("SELECT 1 FROM email_codes")).rowCount, 0);
}));

test("a reset request answers the same for addresses that cannot be recovered", () => withBakery(async ({ base, pool, mailbox }) => {
  await signInSuperadmin(pool, base);
  await pool.query("UPDATE workspace_accounts SET disabled_at = now()");
  for (const email of ["tidak-ada@example.test", "superadmin@example.test", "bakery@example.test"]) {
    await requestCode(base, "/password-reset", { email });
  }
  await setTimeout(200);
  assert.equal(mailbox.length, 0);
}));

test("too many sign-in attempts from one address are refused", () => withBakery(async ({ base }) => {
  const anonymous = apiClient(base, "");
  const guess = { identifier: "tidak-ada", password: "" };
  // The harness already signed in once.
  await Promise.all(Array.from({ length: 29 }, () => anonymous.request("/session/login", guess)));
  const refused = await expectStatus(anonymous, "/session/login", 429, guess);
  assert.ok(Number(refused.headers.get("Retry-After")) > 0);
}));

test("request limits treat one IPv6 network as one visitor", () => {
  assert.equal(addressGroup("203.0.113.7"), "203.0.113.7");
  assert.equal(addressGroup("::ffff:203.0.113.7"), "::ffff:203.0.113.7");
  assert.equal(addressGroup("2001:db8:1:2:aaaa::1"), addressGroup("2001:db8:1:2:bbbb:cccc:dddd:eeee"));
  assert.equal(addressGroup("2001:db8::1"), "2001:db8:0:0");
  assert.notEqual(addressGroup("2001:db8:1:2::1"), addressGroup("2001:db8:1:3::1"));
});

test("a failed delivery is reported and can be retried at once", () => withBakery(async ({ base, pool }) => {
  const refused = await expectStatus(apiClient(base, ""), "/registration", 502, visitor);
  assert.match((await refused.json()).message, /belum bisa dikirim/);
  assert.equal((await pool.query("SELECT 1 FROM email_codes")).rowCount, 0);
  await expectStatus(apiClient(base, ""), "/registration", 502, visitor);
}, false, async () => { throw new Error("SMTP mati"); }));
