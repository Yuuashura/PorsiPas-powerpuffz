import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MAX_STOCK_GRAMS } from "../shared/inventory";
import { QuantityField } from "../src/components/quantity-field";
import { assessAdjustment, newAdjustment } from "../src/features/inventory/adjustment-draft";
import { markedChoice, matchesSearch } from "../src/lib/search";
import { tidyDigits, typeNumber, wholeNumberProblem } from "../src/lib/whole-number";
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

/** Presses one key after another, the way a field sees it. `<` is the Backspace key. */
function typeKeys(keys: string, max = 100_000_000) {
  const start = { text: "", refusal: "", wrongCharacter: false };
  return [...keys].reduce((typed, key) => typeNumber(typed, key === "<" ? typed.text.slice(0, -1) : typed.text + key, { min: 0, max }), start);
}

test("a refused comma or dot takes the digits behind it along, so no other number is saved", () => {
  for (const [keys, text] of [["12.000,00", "12"], ["1,5", "1"], ["0,5", "0"], ["2.5", "2"], ["1a2", "1"]]) {
    const typed = typeKeys(keys);
    assert.equal(typed.text, text, keys);
    assert.match(typed.refusal, /^Tulis bilangan bulat/, keys);
  }
  assert.deepEqual([typeKeys("1,<25").text, typeKeys("1,<25").refusal], ["25", ""], "erasing starts again");
  assert.deepEqual([typeKeys("-5").text, typeKeys("-5").refusal !== ""], ["5", true], "the minus stays named while its digit is typed");
  assert.deepEqual([typeKeys("132", 12).text, typeKeys("13", 12).refusal], ["12", "Maksimal 12."], "a digit too many is only left out");
  assert.equal(typeKeys("05").text, "5");
  assert.equal(typeKeys("2,50", 21).text, "2", "a digit above the limit does not end the refusal");
  assert.equal(typeNumber(typeKeys("40."), "120", { min: 0, max: 500 }).text, "120", "another number over the whole field is a new start");
});

test("scrolling and arrow keys cannot change a number, and every date is picked in the same calendar", () => {
  const markup = renderToStaticMarkup(createElement(QuantityField, { label: "Jumlah", max: 500, defaultValue: 12 }));
  assert.match(markup, /<input[^>]* type="text" inputMode="numeric"[^>]* value="12"/);
  for (const file of globSync("src/**/*.tsx")) assert.doesNotMatch(readFileSync(file, "utf8"), /type=\W*(?:number|date)\b/, file);
});
