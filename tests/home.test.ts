import assert from "node:assert/strict";
import { test } from "node:test";
import { readCodeRequest } from "../src/features/access/code-request";
import { adminContacts } from "../src/features/home/admin-contacts";
import { productionExample } from "../src/features/home/production-example";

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
  const request = { token: "abc", email: "toko@example.test" };
  assert.deepEqual(readCodeRequest({ ...request, lain: 1 }), request);
  for (const state of [null, undefined, "abc", {}, { token: "abc" }, { ...request, email: 1 }]) assert.equal(readCodeRequest(state), null);
});
