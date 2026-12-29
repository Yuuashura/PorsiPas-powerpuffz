import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { BakeryAccount } from "../shared/accounts";
import type { Page } from "../shared/paging";
import type { PlanningCatalogData } from "../shared/catalog";
import type { Session } from "../shared/workspace";
import { saveSuperadmin } from "../server/access/superadmin";
import { apiClient, expectStatus, signIn, signInSuperadmin, withBakery, type Api } from "./harness";

const bakery = { name: "Bakery Baru", email: "baru@example.test", password: "kata-sandi-awal" };
const bakeryLogin = { identifier: bakery.email, password: bakery.password };

async function findAccount(superadmin: Api, email: string) {
  const account = (await superadmin.get<Page<BakeryAccount>>(`/accounts?search=${email}`)).rows.find((item) => item.email === email);
  assert.ok(account, email);
  return account;
}

test("account management and bakery data stay separate between roles", () => withBakery(async ({ api, base, pool }) => {
  const superadmin = await signInSuperadmin(pool, base);
  const { bakeryId } = await findAccount(superadmin, "bakery@example.test");
  const requests: [path: string, body?: object, method?: string][] = [
    ["/accounts"], ["/accounts", bakery],
    [`/accounts/${bakeryId}/password`, { password: "kata-sandi-lain" }, "PUT"],
    [`/accounts/${bakeryId}/active`, { active: false }, "PUT"],
  ];
  for (const [path, body, method] of requests) {
    await expectStatus(apiClient(base, ""), path, 401, body, method);
    await expectStatus(api, path, 403, body, method);
  }
  for (const path of ["/dashboard", "/inventory/materials", "/profile", "/reports"]) await expectStatus(superadmin, path, 403);
  assert.equal((await findAccount(superadmin, "bakery@example.test")).active, true);
  assert.equal((await superadmin.get<Session>("/session")).role, "superadmin");
  assert.equal((await api.get<Session>("/session")).role, "bakery");
}));

test("superadmin registers a bakery that starts with its own empty workspace", () => withBakery(async ({ base, pool }) => {
  const superadmin = await signInSuperadmin(pool, base);
  for (const input of [{ name: " " }, { email: "bukan-email" }, { password: "1234567" }, { password: "a".repeat(129) }]) {
    await expectStatus(superadmin, "/accounts", 400, { ...bakery, ...input });
  }
  const created = await expectStatus(superadmin, "/accounts", 201, { ...bakery, email: " BARU@example.test " });
  assert.deepEqual(created.headers.getSetCookie(), []);
  await expectStatus(superadmin, "/accounts", 409, bakery);
  await expectStatus(superadmin, "/accounts", 409, { ...bakery, email: "superadmin@example.test" });
  assert.equal((await pool.query("SELECT 1 FROM bakeries WHERE name = $1", [bakery.name])).rowCount, 1);

  const accounts = (await superadmin.get<Page<BakeryAccount>>("/accounts")).rows;
  assert.equal(accounts.length, 2);
  assert.deepEqual(Object.keys(accounts[0]).sort(), ["active", "bakeryId", "bakeryName", "email", "username"]);
  const account = await signIn(base, bakery);
  assert.deepEqual((await account.get<PlanningCatalogData>("/catalog")).products, []);
}));

test("deactivation ends open sessions and reactivation restores the same bakery data", () => withBakery(async ({ base, pool }) => {
  const superadmin = await signInSuperadmin(pool, base);
  await expectStatus(superadmin, "/accounts", 201, bakery);
  const account = await signIn(base, bakery);
  await expectStatus(account, "/inventory/materials", 201, { code: "TEPUNG", name: "Tepung", stockGrams: 800, costPerKgIdr: 12000 });
  const path = `/accounts/${(await findAccount(superadmin, bakery.email)).bakeryId}/active`;

  await expectStatus(superadmin, path, 400, { active: "false" }, "PUT");
  await expectStatus(superadmin, `/accounts/${randomUUID()}/active`, 404, { active: false }, "PUT");
  await expectStatus(superadmin, path, 200, { active: false }, "PUT");
  assert.equal((await findAccount(superadmin, bakery.email)).active, false);
  await expectStatus(account, "/inventory/materials", 401);
  await expectStatus(apiClient(base, ""), "/session/login", 403, bakeryLogin);
  await expectStatus(apiClient(base, ""), "/session/login", 401, { ...bakeryLogin, password: "salah-sekali" });

  await expectStatus(superadmin, path, 200, { active: true }, "PUT");
  await expectStatus(account, "/inventory/materials", 401);
  const restored = await signIn(base, bakery);
  assert.equal((await restored.get<object[]>("/inventory/materials")).length, 1);
}));

test("a password reset replaces the old password and signs out only that bakery", () => withBakery(async ({ api, base, pool }) => {
  const superadmin = await signInSuperadmin(pool, base);
  await expectStatus(superadmin, "/accounts", 201, bakery);
  const account = await signIn(base, bakery);
  const path = `/accounts/${(await findAccount(superadmin, bakery.email)).bakeryId}/password`;

  await expectStatus(superadmin, path, 400, { password: "1234567" }, "PUT");
  await expectStatus(account, "/profile", 200);
  await expectStatus(superadmin, path, 200, { password: "kata-sandi-baru" }, "PUT");
  await expectStatus(account, "/profile", 401);
  await expectStatus(api, "/profile", 200);
  await expectStatus(apiClient(base, ""), "/session/login", 401, bakeryLogin);
  await signIn(base, { ...bakery, password: "kata-sandi-baru" });
}));

test("setup keeps one superadmin and refuses weak or conflicting credentials", () => withBakery(async ({ base, pool }) => {
  const previous = await signInSuperadmin(pool, base);
  await assert.rejects(saveSuperadmin(pool, { email: "pusat@example.test", password: "pendek" }));
  await assert.rejects(saveSuperadmin(pool, { email: "bakery@example.test", password: "kata-sandi-kuat" }));
  await expectStatus(previous, "/accounts", 200);

  const replacement = { email: "pusat@example.test", password: "kata-sandi-kuat" };
  await saveSuperadmin(pool, replacement);
  await expectStatus(previous, "/accounts", 401);
  await expectStatus(await signIn(base, replacement), "/accounts", 200);
  assert.equal((await pool.query("SELECT 1 FROM superadmins")).rowCount, 1);
}));
