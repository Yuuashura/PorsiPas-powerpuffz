import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MAX_STOCK_GRAMS } from "../shared/inventory";
import { QuantityField } from "../src/components/quantity-field";
import { assessAdjustment, newAdjustment } from "../src/features/inventory/adjustment-draft";
import { markedChoice, matchesSearch } from "../src/lib/search";
import { isWholeDay } from "../src/lib/use-pages";
import { tidyDigits, wholeNumberProblem } from "../src/lib/whole-number";
import type { ProductInput } from "../shared/catalog";
import { assessRecipe, newRecipeLine, planningProductInput } from "../src/features/planning-flow/catalog/product-draft";

const bread: ProductInput = { name: "Roti", code: "ROTI", kind: "Manis", variety: "" };
const recipe = [{ materialCode: "ADONAN", gramsPerTray: 600 }];
const draft = { trayYield: "12", recipe: recipe.map(newRecipeLine) };

test("recipe cost and opening cost distinguish unavailable, cleared and explicit zero", () => {
  const materials = [{ code: "ADONAN", name: "Adonan", costPerKgIdr: 25_000, stockGrams: 1000 }];
  const estimate = assessRecipe(draft, materials);
  assert.equal(estimate.costPerBreadIdr, 1250);
  assert.equal(assessRecipe({ ...draft, trayYield: "" }, materials).costPerBreadIdr, null);
  assert.equal(assessRecipe({ ...draft, recipe: [] }, materials).missingIngredient, false);
  assert.equal(assessRecipe({ ...draft, recipe: [newRecipeLine()] }, materials).missingIngredient, true);
  const fields = new FormData();
  fields.set("openingUnits", "3");
  for (const cost of ["1250", "0", ""]) {
    fields.set("openingCost", cost);
    const input = planningProductInput(bread, draft, fields, true);
    assert.equal(input.openingCostIdr, cost === "" ? null : Number(cost));
    assert.equal(input.openingUnits, 3);
    assert.deepEqual(input.recipe, recipe);
  }
});

test("editing does not recreate opening stock and processed products ignore hidden recipe fields", () => {
  const fields = new FormData();
  fields.set("openingUnits", "5");
  fields.set("openingCost", "10");
  fields.set("stockUnit", "porsi");
  const edit = planningProductInput(bread, draft, fields, false);
  assert.equal(edit.openingUnits, 0);
  assert.equal(edit.openingCostIdr, null);
  assert.equal(edit.stockUnit, null);
  const identity = { ...bread, kind: "Olahan" as const };
  assert.deepEqual(planningProductInput(identity, draft, fields, true),
    { ...identity, recipe: [], unitsPerTray: 1, stockUnit: "porsi", openingUnits: 0, openingCostIdr: null });
});

test("an inventory receipt adds grams while a correction needs a reason and the last recorded balance", () => {
  const material = { code: "B", name: "Bahan", stockGrams: 400 };
  const receipt = { ...newAdjustment("receipt"), quantity: "30" };
  const correction = { ...newAdjustment("correction"), quantity: "0", note: "  Habis " };
  const added = assessAdjustment(material, receipt);
  assert.equal(added.afterGrams, 430);
  assert.deepEqual(added.adjustment, { id: receipt.id, materialCode: "B", kind: "receipt", grams: 30, note: "", costPerKgIdr: null });
  assert.deepEqual(assessAdjustment(material, correction), {
    afterGrams: 0, totalIdr: null,
    adjustment: { id: correction.id, materialCode: "B", kind: "correction", grams: 0, expectedGrams: 400, note: "Habis" },
  });
  for (const quantity of ["", "400", "-1", "2.5"]) {
    assert.equal(assessAdjustment(material, { ...correction, quantity }).adjustment, null);
  }
  assert.equal(assessAdjustment(material, { ...correction, note: " " }).adjustment, null);
  assert.equal(assessAdjustment(material, { ...receipt, quantity: "0" }).adjustment, null);
  assert.equal(assessAdjustment({ ...material, stockGrams: MAX_STOCK_GRAMS }, receipt).adjustment, null);
});

test("a purchase shows its total and waits until its price is filled in", () => {
  const material = { code: "B", name: "Bahan", stockGrams: 400, costPerKgIdr: 14_000 };
  const purchase = { ...newAdjustment("receipt", "15000"), quantity: "10000" };
  const { totalIdr, afterGrams, adjustment } = assessAdjustment(material, purchase);
  assert.deepEqual([totalIdr, afterGrams, adjustment?.kind === "receipt" && adjustment.costPerKgIdr], [150_000, 10_400, 15_000]);
  assert.deepEqual(assessAdjustment(material, { ...purchase, price: "" }), { afterGrams: 10_400, totalIdr: null, adjustment: null });
  assert.equal(assessAdjustment(material, { ...purchase, price: "0" }).totalIdr, 0);
});

test("a search finds words in any order and ignores capitals and extra spaces", () => {
  const found = (query: string) => matchesSearch(query, "Roti Pisang Cokelat", "MNS-PISANG-COKELAT");
  for (const query of ["", "  ", "pisang", "COKELAT  roti", "mns-pis", "sang cok"]) assert.equal(found(query), true, query);
  for (const query of ["keju", "pisang keju"]) assert.equal(found(query), false, query);
});

test("the arrow keys stop at both ends of a list, and Enter always takes something on the screen", () => {
  const found = ["ROTI", "KEJU", "DONAT"].map((value) => ({ value }));
  const taken = (marked: string, step?: number) => markedChoice(found, marked, step)?.value;
  assert.deepEqual([taken("KEJU"), taken("KEJU", 1), taken("KEJU", -1)], ["KEJU", "DONAT", "ROTI"]);
  assert.deepEqual([taken("ROTI", -1), taken("DONAT", 1)], [undefined, undefined]);
  assert.equal(taken("HILANG"), "ROTI", "a mark that the search has hidden moves to the first result");
  assert.equal(markedChoice([], "ROTI"), undefined);
});

test("a date is only asked for once its year is complete", () => {
  assert.deepEqual(["", "2026-12-30", "0002-12-30", "0020-12-30", "0202-12-30", "20266-12-30"].map(isWholeDay), [true, true, false, false, false, false]);
});

test("a number field takes digits within its limits and names what is wrong", () => {
  const limits = { min: 1, max: 1500, required: true };
  for (const accepted of ["1", "1500"]) assert.equal(wholeNumberProblem(accepted, limits), "", accepted);
  for (const refused of ["-1", "2.5", "1.000", "1,5", "1e3", "12 roti", "1 2"]) assert.match(wholeNumberProblem(refused, limits), /^Tulis bilangan bulat/, refused);
  assert.equal(wholeNumberProblem("1501", limits), "Maksimal 1.500.");
  assert.equal(wholeNumberProblem("0", limits), "Minimal 1.");
  assert.equal(wholeNumberProblem("", limits), "Wajib diisi dengan bilangan bulat.");
  assert.equal(wholeNumberProblem("", { ...limits, required: false }), "");
});

test("a digit typed behind a zero replaces it, and a pasted number loses its spaces", () => {
  assert.deepEqual(["03", "0", "00", "", " 12 ", "105", "0a"].map(tidyDigits), ["3", "0", "0", "", "12", "105", "0a"]);
});

test("scrolling and arrow keys cannot change a number, because no field is a browser number field", () => {
  const markup = renderToStaticMarkup(createElement(QuantityField, { label: "Jumlah", max: 500, defaultValue: 12 }));
  assert.match(markup, /<input[^>]* type="text" inputMode="numeric"[^>]* value="12"/);
  for (const file of globSync("src/**/*.tsx")) assert.doesNotMatch(readFileSync(file, "utf8"), /type=\W*number/, file);
});
