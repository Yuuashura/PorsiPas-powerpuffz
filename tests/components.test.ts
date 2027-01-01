import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { basename, join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// These components bring their styles and photos along, which only the build understands.
registerHooks({ load: (url, context, next) => /\.(css|webp)$/.test(url) ? { format: "module", source: "export default ''", shortCircuit: true } : next(url, context) });
const { BreadShop } = await import("../src/components/bread-shop");
const { Calendar } = await import("../src/components/calendar");
const { DateField, DateSelect } = await import("../src/components/date-field");
const { DeleteButton } = await import("../src/components/delete-button");
const { SearchSelectField } = await import("../src/components/search-select");
const { NotificationPanel, NotificationProvider } = await import("../src/components/notifications");
const { PageState } = await import("../src/components/page-state");

const choices = [{ value: "TEPUNG", label: "Tepung terigu", detail: "TEPUNG" }, { value: "GULA", label: "Gula pasir", detail: "GULA" }];
const materialField = (value: string) => renderToStaticMarkup(createElement(SearchSelectField, {
  label: "Bahan 1", emptyLabel: "Pilih bahan", placeholder: "Cari nama atau kode", value, choices, onChange: () => undefined,
}));
const sentValue = (markup: string) => /<input class="dropdown-value"[^>]* value="([^"]*)"/.exec(markup)?.[1];

test("a choice that another screen removed counts as no choice", () => {
  assert.equal(sentValue(materialField("GULA")), "GULA");
  const gone = materialField("RAGI");
  assert.match(gone, /aria-label="Bahan 1, Pilih bahan"/);
  assert.equal(sentValue(gone), "");
});

test("a closed dropdown draws none of its choices", () => {
  assert.doesNotMatch(materialField("GULA"), /role="option"/);
});

test("a calendar offers the days inside its limits, with one of them in reach of Tab", () => {
  const markup = renderToStaticMarkup(createElement(Calendar, { value: "2026-12-15", today: "2026-12-30", min: "2026-12-10", max: "2026-12-30", allows: (day) => day !== "2026-12-20", onChoose: () => undefined }));
  const days = [...markup.matchAll(/<td aria-selected="(true|false)"[^>]*><button([^>]*)>(\d+)<\/button>/g)].map(([, selected, attributes, number]) => ({ selected: selected === "true", attributes, number }));
  assert.equal(days.length, 42);
  const refused = days.filter(({ attributes }) => attributes.includes('aria-disabled="true"')).map(({ number }) => Number(number));
  assert.deepEqual([42 - refused.length, refused.includes(20), refused.includes(9), refused.includes(31)], [20, true, true, true]);
  assert.deepEqual(days.filter(({ attributes }) => attributes.includes('tabindex="0"')).map(({ number, selected }) => [number, selected]), [["15", true]]);
  assert.match(days.find(({ attributes }) => attributes.includes('aria-current="date"'))?.attributes ?? "", /aria-label="Rabu, 30 Desember 2026"/);
  assert.match(markup, /Desember 2026/);
});

test("a date field names its date and draws no calendar while it is closed", () => {
  const field = (value: string) => renderToStaticMarkup(createElement(DateField, { label: "Dari", value, today: "2026-12-30", onChange: () => undefined }));
  assert.match(field(""), /aria-label="Dari, Pilih tanggal"/);
  assert.match(field("2026-12-15"), /aria-label="Dari, 15 Des 2026"/);
  assert.doesNotMatch(field("2026-12-15"), /<table/);
});

test("a date in a form is sent under its name, and one that is required cannot be taken away", () => {
  const field = (required: boolean) => renderToStaticMarkup(createElement(DateField, { label: "Hari pertama", name: "firstDay", required, value: "2026-12-30", onChange: () => undefined }));
  assert.match(field(true), /<input class="dropdown-value"[^>]* name="firstDay" value="2026-12-30"/);
  assert.deepEqual([true, false].map((required) => field(required).includes("Hapus tanggal")), [false, true]);
});

test("a report shows its latest day, and an address that is no date leaves the choice open", () => {
  const shown = (asked: string | null) => /aria-label="Tanggal laporan, ([^"]+)"/.exec(renderToStaticMarkup(createElement(DateSelect, { label: "Tanggal laporan", dates: ["2026-12-30", "2026-12-28"], asked, onChange: () => undefined })))?.[1];
  assert.deepEqual([null, "2026-12-28", "kemarin"].map(shown), ["Rabu, 30 Desember 2026", "Senin, 28 Desember 2026", "Pilih tanggal"]);
});

test("the notifications do not claim that there are none before the server has answered", () => {
  const markup = renderToStaticMarkup(createElement(NotificationProvider, null, createElement(NotificationPanel)));
  assert.match(markup, /Memuat pengumuman/);
  assert.doesNotMatch(markup, /Belum ada pengumuman/);
});

test("the breads stay silent for screen readers, which only meet the text and the button that stops the motion", () => {
  assert.match(renderToStaticMarkup(createElement(BreadShop)),
    /^<div class="bread-shop"[^>]*><p [^>]*aria-hidden="true">[^<]*<\/p><div [^>]*aria-hidden="true">.*<\/div><button [^>]*aria-label="Jeda gerak etalase"[^>]*><\/button><\/div>$/);
  assert.match(renderToStaticMarkup(createElement(PageState, { error: "", retry: () => undefined })),
    /^<div class="state-panel" role="status"><svg [^>]*aria-hidden="true">.*<\/svg><div>Memuat data…<\/div><\/div>$/);
});

test("a button that only shows the bin still names what it deletes", () => {
  assert.match(renderToStaticMarkup(createElement(DeleteButton, { label: "Hapus Tepung terigu", onClick: () => undefined })),
    /^<button [^>]*aria-label="Hapus Tepung terigu" title="Hapus Tepung terigu"><svg [^>]*aria-hidden="true">.*<\/svg><\/button>$/);
});

test("only the shelves with their pause button and the waiting sign move without an end", () => {
  const styles = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((path) => path.endsWith(".css"));
  const endless = styles.flatMap((path) => [...readFileSync(join("src", path), "utf8").matchAll(/animation[^;]*\binfinite\b/g)].map(() => basename(path)));
  assert.deepEqual(endless.sort(), ["bread-shop.css", "bread-shop.css", "bread-shop.css", "motion.css"]);
});
