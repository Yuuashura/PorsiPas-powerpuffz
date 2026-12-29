import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { SaleSources } from "../shared/bread-stock";
import { dayAfter } from "../shared/operations";
import type { ProductionDay } from "../shared/production";
import { confirmProductionStage } from "../server/planning-flow/production";
import {
  bread, cheese, confirmMorning, expectStatus, planningBakery, readMaterials, readMovements, withBakery, type Api,
} from "./harness";

async function planOneTray(api: Api) {
  const { businessDate, dayPath: path } = await confirmMorning(api);
  const plan = { productCode: bread, trays: 1, previousTrays: null, usedTrays: 0 };
  await expectStatus(api, path + "/production-draft", 200, { selections: [plan], acknowledgeShortage: false });
  const stage = { productCode: bread, trays: 1, units: 12, usage: { ADONAN: 600, COKELAT: 120 } };
  return { businessDate, path, stage, plan };
}

test("competing stages cannot spend the same last tray or overwrite a new draft", () =>
  withBakery(async ({ api }) => {
    const { stage, plan, path } = await planOneTray(api);
    const endpoint = path + "/production-stage";
    const requests = [randomUUID(), randomUUID()].map(id => ({ ...stage, id }));
    const responses = await Promise.all(requests.map(request => api.request(endpoint, request)));
    assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
    const winner = requests[responses.findIndex(response => response.ok)];
    await expectStatus(api, endpoint, 200, winner);
    await expectStatus(api, endpoint, 409, { ...winner, units: 11 });
    const production = await api.get<ProductionDay>("/production");
    assert.equal(production.stages.length, 1);
    assert.equal(production.stages[0].units, 12);
    assert.equal(production.products.find(product => product.code === bread)?.plan?.usedTrays, 1);
    const draft = { selections: [{ ...plan, previousTrays: 1 }], acknowledgeShortage: false };
    await expectStatus(api, path + "/production-draft", 409, draft);
    await expectStatus(api, path + "/production-draft", 200, {
      ...draft, selections: [{ ...plan, previousTrays: 1, usedTrays: 1 }],
    });
    assert.equal((await readMaterials(api)).find(material => material.code === "ADONAN")?.stockGrams, 19_400);
  }, true));

test("stock typed in with a new product is sold before bread that was baked the evening before", () => withBakery(async ({ api }) => {
  const { businessDate, dayPath } = await confirmMorning(api);
  const kept = [[bread, 4], [cheese, 8]].map(([productCode, stored]) =>
    ({ productCode, targetCode: null, allocation: { stored, processed: 0, redirected: 0, discarded: 0 } }));
  await expectStatus(api, `/closing/${businessDate}`, 200, { selections: kept });
  const tomorrow = dayAfter(businessDate);
  await expectStatus(api, `${dayPath}/next`, 200, { nextDate: tomorrow });

  const path = `/operation-days/${tomorrow}`;
  const recipe = [{ materialCode: "ADONAN", gramsPerTray: 100 }];
  await expectStatus(api, "/catalog", 201, { code: "PIA", name: "Pia", kind: "Manis", variety: "", unitsPerTray: 10, openingUnits: 10, openingCostIdr: 900, recipe });
  await expectStatus(api, `${path}/morning`, 200, { counts: [[bread, 4], [cheese, 8], ["PIA", 10]].map(([productCode, units]) => ({ productCode, units })) });
  await expectStatus(api, `${path}/forecast`, 200, { productCode: "PIA", units: 20 });
  await expectStatus(api, `${path}/production-draft`, 200, { selections: [{ productCode: "PIA", trays: 1, previousTrays: null, usedTrays: 0 }], acknowledgeShortage: false });
  await expectStatus(api, `${path}/production-stage`, 200, { id: randomUUID(), productCode: "PIA", trays: 1, units: 10, usage: { ADONAN: 100 } });
  await expectStatus(api, `${path}/sales`, 200, { id: randomUUID(), productCode: "PIA", units: 5 });
  const { lots } = await api.get<SaleSources>(`${path}/sale-sources/PIA`);
  assert.deepEqual(lots.map(({ source, availableUnits }) => [source, availableUnits]), [["opening", 5], ["production", 10]]);
}, true));

test("a failed stage rolls back lots, material usage and production before the same id succeeds", () =>
  withBakery(async ({ api, pool }) => {
    const { businessDate, stage, path } = await planOneTray(api);
    const request = { ...stage, id: randomUUID() };
    const readStock = async () => [await readMaterials(api), await readMovements(api)];
    const before = await readStock();
    await pool.query("ALTER TABLE daily_product_results ADD CONSTRAINT reject_stage CHECK (produced_units = 0) NOT VALID");
    await assert.rejects(confirmProductionStage(pool, planningBakery, businessDate, request),
      { code: "23514", constraint: "reject_stage" });
    assert.deepEqual(await readStock(), before);
    assert.equal((await pool.query("SELECT 1 FROM bread_lots WHERE id = $1", [request.id])).rowCount, 0);
    assert.deepEqual((await api.get<ProductionDay>("/production")).stages, []);
    await pool.query("ALTER TABLE daily_product_results DROP CONSTRAINT reject_stage");
    await expectStatus(api, path + "/production-stage", 200, request);
  }, true));

test("invalid draft and stage inputs do not alter plans, inventory or sales", () =>
  withBakery(async ({ api }) => {
    const { path, plan, stage } = await planOneTray(api);
    const before = await api.get<ProductionDay>("/production");
    const inventory = await readMaterials(api);
    for (const selection of [{ ...plan, trays: -1 }, { ...plan, previousTrays: "1" }, { ...plan, usedTrays: 0.5 }]) {
      await expectStatus(api, path + "/production-draft", 400, { selections: [selection], acknowledgeShortage: false });
    }
    for (const input of [{ usage: [] }, { usage: {} }, { usage: { ADONAN: 0, COKELAT: 0 } },
      { trays: 0 }, { units: 13 }, { usage: { ADONAN: 0.5, COKELAT: 2 } }]) {
      await expectStatus(api, path + "/production-stage", 400, { ...stage, id: randomUUID(), ...input });
    }
    await expectStatus(api, path + "/sales", 400, { id: randomUUID(), productCode: bread, units: 0 });
    assert.deepEqual(await api.get("/production"), before);
    assert.deepEqual(await readMaterials(api), inventory);
    assert.deepEqual(await readMovements(api), []);
  }, true));
