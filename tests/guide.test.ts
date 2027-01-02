import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { searchGuide } from "../src/features/guide/guide-search";
import { planningGuide } from "../src/features/planning-flow/guide/planning-guide";
import { shiftGuide } from "../src/features/shift-flow/guide/shift-guide";
import { subpageTitle } from "../src/features/workspace/subpage-title";
import { guideAnchor } from "../src/lib/guide-anchor";

// Both modes use the pages in the shared folders, and a few of the fields there belong to one mode only.
const modes = [
  { guide: planningGuide, folder: "planning-flow", missing: ["Varian (opsional)", "Jenis roti"] },
  {
    guide: shiftGuide, folder: "shift-flow",
    missing: ["Varian rasa atau isian (opsional)", "Jenis produk", "Harga beli per kg (Rp)", "Harga per kilogram (Rp)", "Kapasitas oven per hari (loyang)"],
  },
];
const sharedPages = globSync("src/features/{access,catalog,inventory,workspace}/**/*.tsx");
const read = (file: string) => readFileSync(file, "utf8");

/** The words above a field. A label that depends on the mode names both, and one that names a product or material is left out. */
function fieldLabels(source: string) {
  const labels = [...source.matchAll(/<(?:(?:Text|Quantity|Select|SearchSelect|Password|Email|Username|Search|Date)Field|SearchSelect|DateSelect|ListFilter)\b[^>]*?\blabel=("[^"]+"|\{[^}]+\})/g)];
  return labels.flatMap(([, label]) => [...label.matchAll(/"([A-Z][^"]+)"/g)].map(([, text]) => text));
}

for (const { guide, folder, missing } of modes) {
  const topics = guide.sections.flatMap((section) => section.topics);
  const [workspace] = globSync(`src/features/${folder}/*-workspace.tsx`);
  const routes = [...read(workspace).matchAll(/<Route path="([^":*]+)"/g)].map(([, path]) => path).filter((path) => path !== "/panduan");

  test(`every page of the ${folder} has a topic that its Panduan button opens`, () => {
    assert.ok(routes.length > 8, String(routes.length));
    const explained = new Set(topics.flatMap(({ path }) => path ?? []));
    assert.deepEqual(routes.filter((path) => !explained.has(path)), []);
    assert.deepEqual([...explained].filter((path) => !routes.includes(path)), []);
    for (const path of routes) assert.ok(topics.some((topic) => topic.path === path && topic.id === guideAnchor(path)), path);
  });

  test(`every field of the ${folder} is explained`, () => {
    const files = [...sharedPages, ...globSync(`src/features/${folder}/**/*.tsx`)];
    const labels = new Set(files.flatMap((file) => fieldLabels(read(file))).filter((label) => !missing.includes(label)));
    assert.ok(labels.size > 25, String(labels.size));
    const names = new Set(topics.flatMap(({ fields = [] }) => fields.map(({ name }) => name)));
    assert.deepEqual([...labels].filter((label) => !names.has(label)), []);
  });

  test(`the anchors of the ${folder} guide lead to one place each`, () => {
    const anchors = ["mulai", "istilah", "contoh", "bantuan", ...guide.sections.map(({ id }) => id), ...topics.map(({ id }) => id)];
    assert.equal(new Set(anchors).size, anchors.length);
  });
}

test("the tab of the guide carries its name, because no menu lists it", () => {
  assert.equal(subpageTitle("/panduan"), "Panduan");
  assert.equal(subpageTitle("/panduan/lain"), "Halaman tidak ditemukan");
});

test("a search in the guide keeps what contains every word and an empty one keeps everything", () => {
  const { termGroups, sections, questions } = planningGuide;
  assert.deepEqual(searchGuide(planningGuide, ""), { termGroups, sections, questions });
  const found = searchGuide(planningGuide, "tertua FIFO");
  assert.deepEqual(found.sections.flatMap(({ topics }) => topics.map(({ id }) => id)), ["penjualan"]);
  assert.ok(searchGuide(planningGuide, "kapasitas oven").termGroups.some(({ terms }) => terms.some(({ name }) => name === "Kapasitas oven per hari")));
  assert.deepEqual(searchGuide(planningGuide, "zzz"), { termGroups: [], sections: [], questions: [] });
});
