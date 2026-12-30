import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// These components bring their styles along, which only the build understands.
registerHooks({ load: (url, context, next) => url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context) });
const { SearchSelectField } = await import("../src/components/search-select");
const { NotificationPanel, NotificationProvider } = await import("../src/components/notifications");

const choices = [{ value: "TEPUNG", label: "Tepung terigu", detail: "TEPUNG" }, { value: "GULA", label: "Gula pasir", detail: "GULA" }];
const materialField = (value: string) => renderToStaticMarkup(createElement(SearchSelectField, {
  label: "Bahan 1", emptyLabel: "Pilih bahan", placeholder: "Cari nama atau kode", value, choices, onChange: () => undefined,
}));
const sentValue = (markup: string) => /<input class="search-select-value"[^>]* value="([^"]*)"/.exec(markup)?.[1];

test("a choice that another screen removed counts as no choice", () => {
  assert.equal(sentValue(materialField("GULA")), "GULA");
  const gone = materialField("RAGI");
  assert.match(gone, /aria-label="Bahan 1, Pilih bahan"/);
  assert.equal(sentValue(gone), "");
});

test("a closed dropdown draws none of its choices", () => {
  assert.doesNotMatch(materialField("GULA"), /role="option"/);
});

test("the notifications do not claim that there are none before the server has answered", () => {
  const markup = renderToStaticMarkup(createElement(NotificationProvider, null, createElement(NotificationPanel)));
  assert.match(markup, /Memuat pengumuman/);
  assert.doesNotMatch(markup, /Belum ada pengumuman/);
});
