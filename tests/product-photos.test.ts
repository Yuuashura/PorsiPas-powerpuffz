import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import type { CatalogData } from "../shared/catalog";
import { apiClient, expectStatus, signIn, signInSuperadmin, withBakery, type Api } from "./harness";

const pie = { code: "PIA", name: "Pia", kind: "Manis", variety: "", unitsPerTray: 8, openingUnits: 0, recipe: [] };
const pngStart = Buffer.from("89504e470d0a1a0a", "hex");
const photoBytes = (color: string) => Buffer.concat([pngStart, Buffer.from(color)]);
const photoData = (color: string) => `data:image/png;base64,${photoBytes(color).toString("base64")}`;

async function photoAddress(api: Api) {
  const catalog = await api.get<CatalogData>("/catalog");
  assert.doesNotMatch(JSON.stringify(catalog), /base64/, "a list must not carry the photos themselves");
  const address = catalog.products.find(({ code }) => code === pie.code)?.photoUrl;
  assert.ok(address);
  return address.replace("/api", "");
}

test("a photo has its own address, which changes with the photo and only works for its bakery", () => withBakery(async ({ api, base, pool }) => {
  await expectStatus(api, "/catalog", 201, { ...pie, photoData: photoData("cokelat") });
  const first = await photoAddress(api);
  const photo = await expectStatus(api, first, 200);
  assert.equal(photo.headers.get("content-type"), "image/png");
  assert.match(photo.headers.get("cache-control") ?? "", /private.*immutable/);
  assert.deepEqual(Buffer.from(await photo.arrayBuffer()), photoBytes("cokelat"));

  await expectStatus(api, "/catalog/PIA", 200, { ...pie, photoData: photoData("keju") }, "PUT");
  assert.notEqual(await photoAddress(api), first);

  await expectStatus(apiClient(base, ""), first, 401);
  const neighbour = { name: "Toko Sebelah", email: "sebelah@example.test", password: randomUUID() };
  await expectStatus(await signInSuperadmin(pool, base), "/accounts", 201, neighbour);
  await expectStatus(await signIn(base, neighbour), first, 404);
}, true));
