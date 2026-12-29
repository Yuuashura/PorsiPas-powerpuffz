import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { expectStatus, readMaterials, readMovements, withBakery } from "./harness";

test("raw material receipt retries and stock corrections preserve the audit trail", () => withBakery(async ({ api }) => {
  const original = (await readMaterials(api)).find(({ code }) => code === "ADONAN");
  assert.ok(original);
  const receipt = { id: randomUUID(), materialCode: "ADONAN", kind: "receipt", grams: 150, note: "Penerimaan" };
  for (let attempt = 0; attempt < 2; attempt += 1) {
    assert.equal((await api.request("/inventory/adjustments", receipt)).status, 200);
  }
  const correction = { id: randomUUID(), materialCode: "ADONAN", kind: "correction", grams: 500, note: "Hitungan fisik" };
  assert.equal((await api.request("/inventory/adjustments", { ...correction, expectedGrams: original.stockGrams })).status, 409);
  assert.equal((await api.request("/inventory/adjustments", { ...correction, expectedGrams: original.stockGrams + 150 })).status, 200);
  assert.equal((await readMaterials(api)).find(({ code }) => code === "ADONAN")?.stockGrams, 500);
  assert.equal((await readMovements(api)).length, 2);
}));

test("only one concurrent physical count wins, including a zero count, and a replay adds no movement", () =>
  withBakery(async ({ api }) => {
    const endpoint = "/inventory/adjustments";
    const correction = { kind: "correction", materialCode: "ADONAN", expectedGrams: 20_000, note: "Hitung fisik" };
    const counts = [0, 50].map(grams => ({ ...correction, grams, id: randomUUID() }));
    await expectStatus(api, endpoint, 400, { ...counts[0], note: " " });
    const results = await Promise.all(counts.map(count => api.request(endpoint, count)));
    assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
    const winner = counts[results.findIndex(result => result.ok)];
    await expectStatus(api, endpoint, 200, winner);
    await expectStatus(api, endpoint, 409, { ...winner, grams: 10 });
    const receipt = { id: randomUUID(), kind: "receipt", materialCode: "ADONAN", grams: 500, note: "Pasar" };
    await Promise.all([expectStatus(api, endpoint, 200, receipt), expectStatus(api, endpoint, 200, receipt)]);
    const [materials, movements] = [await readMaterials(api), await readMovements(api)];
    assert.equal(materials.find(material => material.code === "ADONAN")?.stockGrams, winner.grams + 500);
    assert.equal(movements.filter(movement => movement.materialCode === "ADONAN").length, 2);
    await expectStatus(api, endpoint, 200, { ...counts[0], id: randomUUID(), expectedGrams: winner.grams + 500 });
  }, true));
