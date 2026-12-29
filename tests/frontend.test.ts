import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import express from "express";
import { protectResponses, serveBuild } from "../server/frontend";

test("the build is served with protected pages, lasting assets and real 404s", async () => {
  const dist = await mkdtemp(join(tmpdir(), "porsipas-dist-"));
  await mkdir(join(dist, "assets"));
  await writeFile(join(dist, "index.html"), "<title>PorsiPas</title>");
  await writeFile(join(dist, "assets", "app-1a2b.js"), "export {};");
  const app = express();
  app.use(protectResponses);
  serveBuild(app, dist);
  const server = app.listen(0, "127.0.0.1");
  try {
    await new Promise((resolve) => server.once("listening", resolve));
    const { port } = server.address() as AddressInfo;
    const open = (path: string, method = "GET") => fetch(`http://127.0.0.1:${port}${path}`, { method });

    for (const path of ["/", "/laporan"]) {
      const page = await open(path);
      assert.equal(page.status, 200, path);
      assert.match(await page.text(), /PorsiPas/);
      assert.match(page.headers.get("content-security-policy") ?? "", /frame-ancestors 'none'/, path);
      assert.equal(page.headers.get("x-content-type-options"), "nosniff");
      assert.doesNotMatch(page.headers.get("cache-control") ?? "", /immutable/, "a page must pick up the next release");
    }
    assert.equal((await open("/laporan", "HEAD")).status, 200, "a monitor asks without reading the page");
    assert.match((await open("/assets/app-1a2b.js")).headers.get("cache-control") ?? "", /immutable/);
    assert.equal((await open("/assets/app-old.js")).status, 404, "a missing file must not answer with the page");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await rm(dist, { recursive: true });
  }
});
