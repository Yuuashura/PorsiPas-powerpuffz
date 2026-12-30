import assert from "node:assert/strict";
import { test } from "node:test";
import { readCodeRequest } from "../src/features/access/code-request";
import { readSignInState } from "../src/features/access/sign-in-state";
import { formatCountdown } from "../src/lib/format";
import { adminContacts } from "../src/features/home/admin-contacts";
import { productionExample } from "../src/features/home/production-example";
import { emailChangeState, readEmailChange } from "../src/features/workspace/email-change";

test("admin contacts link to a usable address and skip empty settings", () => {
  assert.deepEqual(adminContacts({}), []);
  assert.deepEqual(adminContacts({ whatsapp: " ", email: " " }), []);
  assert.deepEqual(adminContacts({ whatsapp: "0800-0000-0000", email: " admin@example.test " }), [
    { label: "WhatsApp", value: "0800-0000-0000", href: "https://wa.me/6280000000000" },
    { label: "Email", value: "admin@example.test", href: "mailto:admin@example.test" },
  ]);
  assert.equal(adminContacts({ whatsapp: "+62 800 0000 0000" })[0].href, "https://wa.me/6280000000000");
});

test("the home page example matches the planning rules", () => {
  const { forecastUnits, neededUnits, choices } = productionExample;
  assert.deepEqual([forecastUnits, neededUnits], [83, 79]);
  assert.deepEqual(choices.map(({ trays, produced, shortage, surplus }) => [trays, produced, shortage, surplus]),
    [[6, 72, 7, 0], [7, 84, 0, 5]]);
});

test("the code page only opens from a complete request", () => {
  const request = { token: "abc", email: "toko@example.test", resendAt: 1_800_000_000_000, lock: { message: "Tunggu", until: 1_800_000_000_000 } };
  assert.deepEqual(readCodeRequest({ ...request, lain: 1 }), request);
  assert.deepEqual(readCodeRequest({ token: "abc", email: "toko@example.test", lock: { until: "besok" } }), { token: "abc", email: "toko@example.test", resendAt: 0, lock: null });
  for (const state of [null, undefined, "abc", {}, { token: "abc" }, { ...request, email: 1 }]) assert.equal(readCodeRequest(state), null);
});

test("a reload keeps the sign-in countdown and the open verification", () => {
  const lock = { identifier: "rotihangat", message: "Tunggu", until: 1_800_000_000_000 };
  const verification = { token: "abc", email: "toko@example.test", resendAt: 1_800_000_000_000, lock: null };
  assert.deepEqual(readSignInState({ lock }), { lock, verification: null });
  assert.deepEqual(readSignInState({ verification }), { lock: null, verification });
  for (const state of [null, undefined, "abc", { lock: { until: "besok" } }]) assert.ok(!readSignInState(state).lock);
  assert.deepEqual([7200, 3661, 872, 60, 9, 0].map(formatCountdown), ["2:00:00", "1:01:01", "14:32", "1:00", "0:09", "0:00"]);
});

test("a reload keeps the step of an email change", () => {
  const request = { token: "abc", email: "toko@example.test", resendAt: 1_800_000_000_000, lock: null };
  for (const change of [{ proof: null, request }, { proof: "bukti", request: null }, { proof: "bukti", request }]) {
    assert.deepEqual(readEmailChange(emailChangeState(change)), change);
  }
  for (const state of [null, undefined, "abc", {}, { proof: 1 }]) assert.deepEqual(readEmailChange(state), { proof: null, request: null });
});
