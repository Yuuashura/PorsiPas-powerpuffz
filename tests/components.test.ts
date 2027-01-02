import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { basename, join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import type { ClosingItem } from "../shared/closing";
import type { ProductionProduct } from "../shared/production";
import { forecastDemand, type MeanErrors } from "../shared/forecast";

// These components bring their styles and photos along, which only the build understands.
registerHooks({ load: (url, context, next) => /\.(css|webp)$/.test(url) ? { format: "module", source: "export default ''", shortCircuit: true } : next(url, context) });
const { BreadShop } = await import("../src/components/bread-shop");
const { Calendar } = await import("../src/components/calendar");
const { DateField, DateSelect } = await import("../src/components/date-field");
const { DeleteButton } = await import("../src/components/delete-button");
const { SearchSelectField } = await import("../src/components/search-select");
const { NotificationPanel, NotificationProvider } = await import("../src/components/notifications");
const { PageState } = await import("../src/components/page-state");
const { ForecastBasis, ForecastResult } = await import("../src/features/planning-flow/forecast/forecast-result");
const { BatchChoices } = await import("../src/features/planning-flow/planning/batch-choices");
const { WasteAnalysis } = await import("../src/features/planning-flow/reports/waste-analysis");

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

const bread = { code: "ROTI-CKT", name: "Roti Cokelat", kind: "Manis" as const, variety: "", photoIndex: 0 };
const plainText = (markup: string) => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

const weekOf = (sold: number[]) => sold.map((soldUnits, index) => ({ businessDate: `2026-12-0${index + 1}`, soldUnits, stockout: false, unmetUnits: null }));

test("the forecast says where demand is heading and how far both averages were off", () => {
  const result = (sold: number[], errors: MeanErrors | null = null) => plainText(renderToStaticMarkup(createElement(ForecastResult, {
    day: { businessDate: "2026-12-08", closed: false, products: [] }, onSaved: () => undefined,
    product: { ...bread, ...forecastDemand(weekOf(sold), null), manualUnits: null, firstDay: "2026-12-08", meanErrors: errors },
  })));
  const rising = [71, 74, 77, 80, 83, 86, 89];
  assert.match(result(rising), /WMA 83 roti SMA pembanding 80 roti WMA di atas SMA, jadi permintaan cenderung naik\. Ketepatan keduanya dibandingkan mulai catatan ke-8 yang permintaannya diketahui\./);
  assert.match(result([...rising].reverse()), /WMA di bawah SMA, jadi permintaan cenderung turun\./);
  assert.match(result([80, 81, 80, 79, 80, 81, 80]), /hampir sama, jadi permintaan cenderung tetap\./);
  assert.match(result(rising, { days: 3, wma: 6.5, sma: 8 }), /Rata-rata meleset \(MAE\) WMA 6,5 roti SMA 8 roti .* pada 3 hari terakhir/);
});

test("the forecast page writes out the sums behind WMA and SMA", () => {
  const history = weekOf([71, 74, 77, 80, 83, 86, 89]);
  const basis = (days: typeof history) => plainText(renderToStaticMarkup(createElement(ForecastBasis, { product: { ...bread, ...forecastDemand(days, null), manualUnits: null, firstDay: "2026-12-08", meanErrors: null } })));
  assert.match(basis(history), /\(71×1 \+ 74×2 \+ 77×3 \+ 80×4 \+ 83×5 \+ 86×6 \+ 89×7\) ÷ 28 = 83/);
  assert.match(basis(history), /\(71 \+ 74 \+ 77 \+ 80 \+ 83 \+ 86 \+ 89\) ÷ 7 = 80/);
  assert.doesNotMatch(basis(history.slice(1)), /WMA/);
});

test("the recommended batch is marked, and the need behind it can be read", () => {
  const product: ProductionProduct = {
    ...bread, unitsPerTray: 12, forecastUnits: 83, openingUnits: 4, carriedOver: true, morningUnits: 4, morningConfirmed: true, producedUnits: 0,
    soldUnits: 0, availableUnits: 4, stockout: false, unmetUnits: null, planClosed: false, plan: null, materials: [],
  };
  const choices = (change: Partial<ProductionProduct> = {}, trays = 7) => plainText(renderToStaticMarkup(createElement(MemoryRouter, null, createElement(BatchChoices, {
    product: { ...product, ...change }, recommended: trays, trays, emptied: false, busy: false, choose: () => undefined, clear: () => undefined,
  }))));
  assert.match(choices(), /83 perkiraan − 0 terjual − 4 stok siap jual 79 roti perlu dibuat · 12 roti per loyang Pilihan jumlah loyang 6 loyang 72 dibuat · 76 roti tersedia Kurang 7 roti 7 loyang · Rekomendasi 84 dibuat/);

  const missed = /8 roti masih dicari pembeli, lebih banyak dari perkiraan/;
  const soldOut = { forecastUnits: 5, soldUnits: 5, availableUnits: 0, stockout: true, unmetUnits: 8 };
  assert.match(choices(soldOut, 0), missed, "a plan that follows the forecast alone would send these buyers away");
  assert.doesNotMatch(choices(soldOut, 0), /Rekomendasi/);
  assert.doesNotMatch(choices(soldOut, 1), missed, "one tray of 12 serves all 8");
  assert.doesNotMatch(choices({ ...soldOut, forecastUnits: 13 }, 0), missed);
  assert.doesNotMatch(choices({ ...soldOut, availableUnits: 8 }, 0), missed);
  assert.doesNotMatch(choices({ ...soldOut, plan: { productCode: "ROTI-CKT", plannedTrays: 1, usedTrays: 0, closed: true } }, 0), missed);
});

test("the waste analysis starts with the bread that was thrown away most and adds up every outcome", () => {
  const item = (code: string, remainingUnits: number, [stored, processed, redirected, discarded]: number[]): ClosingItem => ({
    product: { ...bread, code, name: code }, morningUnits: 0, morningConfirmed: true, morningWasteUnits: 0, morningWasteCostIdr: 0, producedUnits: remainingUnits,
    soldUnits: 0, demandUnknown: false, remainingUnits, unitCostIdr: null, allocation: { stored, processed, redirected, discarded }, targetCode: null,
  });
  const items = [item("A", 6, [5, 0, 0, 1]), item("B", 0, [0, 0, 0, 0]), item("C", 9, [2, 3, 1, 3])];
  const outcomes = { stored: 7, processed: 3, redirected: 1, discarded: 4 };
  const analysis = (closed: boolean, rows: ClosingItem[], remaining: number, discarded = 4) => plainText(renderToStaticMarkup(createElement(MemoryRouter, null, createElement(WasteAnalysis, {
    remaining, report: {
      day: { businessDate: "2026-12-30", closed, wasteCostIdr: 9000, items: rows, targets: [], materialUsage: [] }, planned: {}, processedBatches: [], processedExits: [],
      recentDays: [{ businessDate: "2026-12-29", soldUnits: 1, demandUnits: 1, incomplete: false, surplusUnits: 0, wasteUnits: 0 }],
      outcomes: { ...outcomes, discarded }, failedBatchCostIdr: 0,
    },
  }))));
  const closed = analysis(true, items, 15);
  assert.match(closed, /Asal limbah hari ini Dibuang saat tutup hari 4 roti · Rp\s?9\.000/);
  assert.match(closed, / C Manis Sisa 9 .*Buang 3 A Manis Sisa 6 .*Buang 1 Semua roti Sisa 15 .*Buang 4 /);
  assert.doesNotMatch(closed, / B /);
  assert.match(analysis(false, items, 15, 0), /Hari masih berjalan\. .* Lihat Selasa, 29 Desember 2026/);
  assert.match(analysis(true, [items[1]], 0, 0), /Tidak ada roti sisa pada hari ini\. $/, "without waste no source is listed");
});
