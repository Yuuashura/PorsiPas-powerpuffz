import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, statSync } from "node:fs";
import { areas, cameraLimits, changeView, storefront } from "../src/features/home/bakery-tour";
import { readCodeRequest } from "../src/features/access/code-request";
import { readSignInState } from "../src/features/access/sign-in-state";
import { formatCountdown } from "../src/lib/format";
import { adminContacts } from "../src/features/site/admin-contacts";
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

test("the bakery opens for one area at a time and returns to the storefront", () => {
  const open = changeView(storefront, "roof");
  assert.equal(open.open, true);
  const plan = changeView(storefront, areas[2]);
  assert.equal(plan.open, true);
  assert.equal(plan.area, areas[2]);
  assert.match(plan.area.detail, /83 roti.*4 roti.*79 roti/);
  assert.equal(changeView(plan, areas[5]).area, areas[5]);
  assert.deepEqual(changeView(plan, "roof"), storefront);
  assert.deepEqual(changeView(plan, "reset"), storefront);
  const kitchen = changeView(plan, "kitchen");
  assert.deepEqual(kitchen, changeView(storefront, "kitchen"));
  assert.equal(kitchen.area, null);
  assert.equal(kitchen.open, true);
});

test("the camera turns freely, and stops tilting and zooming at its limits", () => {
  assert.equal(changeView(storefront, { turn: -45 }).angle, storefront.angle - 45);
  assert.equal(changeView(storefront, { turn: 0, tilt: 500 }).elevation, cameraLimits.elevation.max);
  assert.equal(changeView(storefront, { turn: 0, tilt: -500 }).elevation, cameraLimits.elevation.min);
  assert.equal(changeView(storefront, { zoom: 5 }).zoom, cameraLimits.zoom.max);
  assert.equal(changeView(storefront, { zoom: -5 }).zoom, cameraLimits.zoom.min);
});

test("the local bakery model has a detachable roof, six selectable areas and all its textures", () => {
  const model = new URL("../public/miniatur/toko.glb", import.meta.url);
  const bytes = readFileSync(model);
  assert.equal(bytes.toString("ascii", 0, 4), "glTF");
  const gltf = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
  // A click is traced to a direct part of the scene, so every area has to be one.
  const nodes = new Set(gltf.scenes[gltf.scene].nodes.map((index: number) => gltf.nodes[index].name));
  assert.equal(new Set(areas.map(area => area.node)).size, 6);
  for (const name of ["Roof", "Walls", ...areas.map(area => area.node)]) assert.ok(nodes.has(name), name);
  let total = bytes.length;
  assert.ok(gltf.images.length >= 3);
  for (const { uri } of gltf.images) {
    assert.match(uri, /^[\w-]+\.jpg$/);
    total += statSync(new URL(uri, model)).size;
  }
  assert.ok(total < 5_000_000, `${total} bytes`);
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
