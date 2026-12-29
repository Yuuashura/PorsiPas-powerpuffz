import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout } from "node:timers/promises";
import type { Pool } from "pg";
import type { PlanningCatalogData } from "../shared/catalog";
import type { BakeryProfile, Session } from "../shared/workspace";
import { formatWait } from "../shared/accounts";
import { codeEntryLimit, countFailure } from "../server/access/code-failures";
import { hashPassword } from "../server/access/credentials";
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
  assert.equal((await pool.query("SELECT 1 FROM workspace_accounts WHERE email = $1", [visitor.email])).rowCount, 0);
  await expectStatus(anonymous, "/registration/confirm", 400, { token, code: "12345" });
  const wrong = await expectStatus(anonymous, "/registration/confirm", 400, { token, code: wrongVersion(code) });
  assert.equal((await wrong.json()).field, "code");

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

test("an address with a shop gets a code that opens that shop with the new password", () => withBakery(async ({ api, base, pool, mailbox }) => {
  const anonymous = apiClient(base, "");
  const email = "bakery@example.test";
  const login = { identifier: email, password: visitor.password };
  const before = await api.get<Session>("/session");
  const products = (await api.get<PlanningCatalogData>("/catalog")).products.length;
  await requestCode(base, "/registration", { ...visitor, email });
  assert.match(mailbox[0].text, /sudah punya akun PorsiPas/);

  const { token } = await (await expectStatus(anonymous, "/session/login", 202, login)).json();
  assert.match(mailbox[1].text, /sudah punya akun PorsiPas/);
  await skipWaitingTime(pool);
  const resent = await requestCode(base, "/registration/resend", { token });
  await expectStatus(api, "/profile", 200);
  const confirmed = await expectStatus(anonymous, "/registration/confirm", 200, { token: resent, code: lastCode(mailbox) });

  await expectStatus(api, "/profile", 401);
  const owner = apiClient(base, confirmed.headers.getSetCookie()[0].split(";")[0]);
  assert.deepEqual(await owner.get<Session>("/session"), { ...before, username: visitor.username });
  assert.equal((await owner.get<PlanningCatalogData>("/catalog")).products.length, products);
  assert.equal((await pool.query("SELECT 1 FROM workspace_accounts")).rowCount, 1);
  await expectStatus(anonymous, "/session/login", 200, login);
}, true));

test("a shop that already has a username keeps it when its owner registers again", () => withBakery(async ({ base, pool, mailbox }) => {
  await pool.query("UPDATE workspace_accounts SET username = 'roti.lama'");
  const token = await requestCode(base, "/registration", { ...visitor, email: "bakery@example.test" });
  await expectStatus(apiClient(base, ""), "/registration/confirm", 200, { token, code: lastCode(mailbox) });
  assert.deepEqual((await pool.query("SELECT username FROM workspace_accounts")).rows, [{ username: "roti.lama" }]);
}));

test("registering a foreign address does not reset the guesses at its password", () => withBakery(async ({ base }) => {
  const anonymous = apiClient(base, "");
  const email = "bakery@example.test";
  await requestCode(base, "/registration", { ...visitor, email });
  for (let tries = 0; tries < 29; tries += 1) await expectStatus(anonymous, "/session/login", 401, { identifier: email, password: "tebakan-salah" });
  await expectStatus(anonymous, "/session/login", 202, { identifier: email, password: visitor.password });
  await expectStatus(anonymous, "/session/login", 429, { identifier: email, password: "tebakan-salah" });
}));

test("no code opens the superadmin or a disabled shop, and only their mail says so", () => withBakery(async ({ base, pool, mailbox }) => {
  await signInSuperadmin(pool, base);
  await pool.query("UPDATE workspace_accounts SET disabled_at = now()");
  for (const email of ["bakery@example.test", "superadmin@example.test"]) {
    await requestCode(base, "/registration", { ...visitor, email });
    await requestCode(base, "/session/login", { identifier: email, password: visitor.password });
  }
  assert.equal(mailbox.length, 4);
  for (const { subject, text } of mailbox) {
    assert.match(subject, /sudah terdaftar/);
    assert.doesNotMatch(text, /\d{6}/);
  }
}));

test("a taken username is reported before any mail is sent", () => withBakery(async ({ base, pool, mailbox }) => {
  await pool.query("UPDATE workspace_accounts SET username = 'roti.baru'");
  const refused = await expectStatus(apiClient(base, ""), "/registration", 409, visitor);
  assert.match((await refused.json()).message, /Username sudah dipakai/);
  assert.equal(mailbox.length, 0);
}));

test("an expired code stays refused and a right code forgets the wrong ones", () => withBakery(async ({ base, pool, mailbox }) => {
  const anonymous = apiClient(base, "");
  const token = await requestCode(base, "/registration", visitor);
  const code = lastCode(mailbox);
  const wrong = await (await expectStatus(anonymous, "/registration/confirm", 400, { token, code: wrongVersion(code) })).json();
  assert.equal(wrong.field, "code");
  await pool.query("UPDATE email_codes SET expires_at = now()");
  await expectStatus(anonymous, "/registration/confirm", 400, { token, code });
  await pool.query("UPDATE email_codes SET expires_at = now() + interval '1 minute'");
  await expectStatus(anonymous, "/registration/confirm", 200, { token, code });
  assert.equal((await pool.query("SELECT 1 FROM code_failures")).rowCount, 0);
}));

test("thirty wrong codes in a day ban codes and sign-in for two hours", () => withBakery(async ({ base, pool, mailbox }) => {
  const anonymous = apiClient(base, "");
  const login = { identifier: visitor.email, password: visitor.password };
  const token = await requestCode(base, "/registration", visitor);
  const code = lastCode(mailbox);
  const wrong = { token, code: wrongVersion(code) };
  for (let tries = 0; tries < 29; tries += 1) await expectStatus(anonymous, "/registration/confirm", 400, wrong);
  const banned = await (await expectStatus(anonymous, "/registration/confirm", 429, wrong)).json();
  assert.match(banned.message, /30 kali salah.*2 jam/);
  assert.ok(banned.retryAfter > 7190 && banned.retryAfter <= 7200);
  await expectStatus(anonymous, "/registration/confirm", 429, { token, code });
  await skipWaitingTime(pool);
  await expectStatus(anonymous, "/registration/resend", 429, { token });
  const refused = await (await expectStatus(anonymous, "/session/login", 429, login)).json();
  assert.equal(refused.field, "attempts");
  assert.equal(mailbox.length, 1);

  await pool.query("UPDATE code_failures SET banned_until = now()");
  const resumed = await (await expectStatus(anonymous, "/session/login", 202, login)).json();
  await expectStatus(anonymous, "/registration/confirm", 200, { token: resumed.token, code: lastCode(mailbox) });
}));

test("a stranger's wrong reset codes ban the stranger's network and not the owner's", () => withBakery(async ({ api, base, pool, mailbox }) => {
  const anonymous = apiClient(base, "");
  const password = "kata-sandi-benar";
  await pool.query("UPDATE workspace_accounts SET password_hash = $1", [await hashPassword(password)]);
  const login = { identifier: "bakery@example.test", password };
  const token = await requestCode(base, "/password-reset", { email: login.identifier });
  await waitForMail(mailbox, 1);
  const attempt = { token, code: wrongVersion(lastCode(mailbox)), password: "sandi-penyusup" };
  await expectStatus(anonymous, "/password-reset/confirm", 400, attempt);
  await pool.query("UPDATE code_failures SET day_failures = 29");
  await expectStatus(anonymous, "/password-reset/confirm", 429, attempt);

  const refused = await (await expectStatus(anonymous, "/session/login", 429, login)).json();
  assert.match(refused.message, /diblokir 2 jam/);
  await expectStatus(anonymous, "/session/login", 401, { ...login, password: "salah-sekali" });
  await expectStatus(api, "/profile", 200);
  await pool.query("UPDATE code_failures SET visitors = ARRAY['203.0.113.7']");
  await expectStatus(anonymous, "/session/login", 200, login);
}));

test("wrong codes are counted per day, and a ban starts a fresh count", () => {
  const start = new Date("2026-12-29T08:00:00Z");
  const after = (minutes: number) => new Date(start.getTime() + minutes * 60_000);
  let failures = countFailure(undefined, "b", start);
  for (let tries = 0; tries < 28; tries += 1) failures = countFailure(failures, "a", after(tries));
  assert.deepEqual([failures.dayFailures, codeEntryLimit(failures, after(28))], [29, undefined]);
  assert.equal(countFailure(failures, "a", after(24 * 60)).dayFailures, 1);
  failures = countFailure(failures, "a", after(60));
  assert.deepEqual([failures.bannedUntil, failures.visitors], [after(180), ["b", "a"]]);
  assert.equal(codeEntryLimit(failures, after(61))?.retryAfter, 119 * 60);
  assert.equal(codeEntryLimit(failures, after(180)), undefined);
  assert.deepEqual(countFailure(failures, "c", after(181)), { dayEndsAt: after(181 + 24 * 60), dayFailures: 1, bannedUntil: null, visitors: ["c"] });
  assert.deepEqual([45, 60, 61, 7200, 5400].map(formatWait), ["45 detik", "1 menit", "2 menit", "2 jam", "1 jam 30 menit"]);
});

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

test("the wait before another code counts down to the real moment", () => withBakery(async ({ base, pool }) => {
  await requestCode(base, "/password-reset", { email: "bakery@example.test" });
  await pool.query("UPDATE email_codes SET created_at = created_at - interval '40 seconds'");
  const refused = await expectStatus(apiClient(base, ""), "/password-reset", 429, { email: "bakery@example.test" });
  assert.match((await refused.json()).message, /Tunggu (19|20) detik/);
}));

test("signing in before the code was entered sends a new code and finishes the registration", () => withBakery(async ({ base, pool, mailbox }) => {
  const anonymous = apiClient(base, "");
  await requestCode(base, "/registration", visitor);
  await expectStatus(anonymous, "/session/login", 401, { identifier: visitor.email, password: "kata-sandi-salah" });
  assert.equal(mailbox.length, 1);

  for (const [index, identifier] of [visitor.email, visitor.username].entries()) {
    const answer = await expectStatus(anonymous, "/session/login", 202, { identifier, password: visitor.password });
    assert.deepEqual(answer.headers.getSetCookie(), []);
    const { token, email } = await answer.json();
    assert.equal(email, visitor.email);
    assert.equal(mailbox.length, index + 2);
    if (index === 0) continue;
    await expectStatus(anonymous, "/registration/confirm", 200, { token, code: lastCode(mailbox) });
  }
  await signIn(base, visitor);
  assert.equal((await pool.query("SELECT 1 FROM pending_registrations")).rowCount, 0);
}));

test("an unverified sign-in resumes only the registration its password belongs to", () => withBakery(async ({ base, pool, mailbox }) => {
  const anonymous = apiClient(base, "");
  await requestCode(base, "/registration", visitor);
  await skipWaitingTime(pool);
  await requestCode(base, "/registration", { ...visitor, username: "penyusup", password: "sandi-penyusup" });
  const { token } = await (await expectStatus(anonymous, "/session/login", 202, { identifier: visitor.email, password: visitor.password })).json();
  await expectStatus(anonymous, "/registration/confirm", 200, { token, code: lastCode(mailbox) });
  const { rows } = await pool.query("SELECT username FROM workspace_accounts WHERE email = $1", [visitor.email]);
  assert.deepEqual(rows, [{ username: visitor.username }]);
}));

test("unverified sign-ins stay within the hourly code limit", () => withBakery(async ({ base, mailbox }) => {
  const anonymous = apiClient(base, "");
  const login = { identifier: visitor.email, password: visitor.password };
  await requestCode(base, "/registration", visitor);
  for (let sent = 1; sent < 5; sent += 1) await expectStatus(anonymous, "/session/login", 202, login);
  const refused = await expectStatus(anonymous, "/session/login", 429, login);
  const { message, field } = await refused.json();
  assert.match(message, /belum diverifikasi.*satu jam/);
  assert.equal(field, undefined);
  assert.equal(mailbox.length, 5);
}));

test("thirty wrong passwords lock one account for the visitor and leave other accounts open", () => withBakery(async ({ base, pool }) => {
  const anonymous = apiClient(base, "");
  await signInSuperadmin(pool, base);
  const password = "kata-sandi-benar";
  await pool.query("UPDATE workspace_accounts SET password_hash = $1", [await hashPassword(password)]);
  const guess = { identifier: "bakery@example.test", password: "salah-sekali" };
  const wrong = await (await expectStatus(anonymous, "/session/login", 401, guess)).json();
  assert.deepEqual(wrong, { message: "Email, username, atau kata sandi tidak sesuai." });
  await expectStatus(anonymous, "/session/login", 200, { ...guess, password });
  for (let tries = 0; tries < 29; tries += 1) await expectStatus(anonymous, "/session/login", 401, guess);

  const locked = await (await expectStatus(anonymous, "/session/login", 429, guess)).json();
  assert.equal(locked.field, "attempts");
  assert.ok(locked.retryAfter > 890 && locked.retryAfter <= 900);
  await expectStatus(anonymous, "/session/login", 429, { ...guess, identifier: " BAKERY@example.test ", password });
  await expectStatus(anonymous, "/session/login", 401, { ...guess, identifier: "akun-lain" });
}));

test("a password reset lifts the sign-in lock for the email and the username", () => withBakery(async ({ base, pool, mailbox }) => {
  const anonymous = apiClient(base, "");
  await pool.query("UPDATE workspace_accounts SET username = 'roti.lama'");
  const names = ["bakery@example.test", "roti.lama"];
  for (const identifier of names) {
    for (let tries = 0; tries < 30; tries += 1) await anonymous.request("/session/login", { identifier, password: "salah-sekali" });
    await expectStatus(anonymous, "/session/login", 429, { identifier, password: "salah-sekali" });
  }
  const token = await requestCode(base, "/password-reset", { email: names[0] });
  await waitForMail(mailbox, 1);
  const reset = await expectStatus(anonymous, "/password-reset/confirm", 200, { token, code: lastCode(mailbox), password: "kata-sandi-baru" });
  assert.deepEqual(await reset.json(), {});
  for (const identifier of names) await expectStatus(anonymous, "/session/login", 200, { identifier, password: "kata-sandi-baru" });
}));

test("parallel guesses cannot pass the sign-in limit together", () => withBakery(async ({ base }) => {
  const guess = { identifier: "tidak-ada", password: "salah-sekali" };
  const answers = await Promise.all(Array.from({ length: 40 }, () => apiClient(base, "").request("/session/login", guess)));
  const refused = answers.filter(({ status }) => status === 429).length;
  assert.ok(refused >= 10, String(refused));
}));

test("too many sign-in attempts from one address are refused", () => withBakery(async ({ base }) => {
  const anonymous = apiClient(base, "");
  const guess = { identifier: "tidak-ada", password: "" };
  // The harness already signed in once. Every guess names another account, so only the limit per address applies.
  await Promise.all(Array.from({ length: 99 }, (_, index) => anonymous.request("/session/login", { ...guess, identifier: `akun-${index}` })));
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
