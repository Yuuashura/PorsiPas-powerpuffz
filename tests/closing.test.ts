import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyAllocation, type ClosingData, type ClosingItem } from "../shared/closing";
import { parseClosingSelections } from "../server/planning-flow/closing";
import { deriveClosingDraft } from "../src/features/planning-flow/closing/closing-draft";

function bread(code: string, remainingUnits: number): ClosingItem {
  return {
    product: { code, name: code, kind: "Manis", variety: "", photoIndex: null },
    morningUnits: remainingUnits, morningConfirmed: true, morningWasteUnits: 0, morningWasteCostIdr: 0, producedUnits: 0, soldUnits: 0, demandUnknown: false, remainingUnits,
    unitCostIdr: 1000, allocation: null, targetCode: null,
  };
}

const chocolate = bread("COKELAT", 4);
const day: ClosingData = {
  businessDate: "2026-12-25", closed: false, wasteCostIdr: null, items: [chocolate], materialUsage: [],
  targets: [{ code: "KERING", name: "Roti kering", unit: "bungkus", availableUnits: 0 }],
};
const edits = {
  COKELAT: { allocation: { stored: 3, processed: 1, redirected: 0, discarded: 0 }, targetCode: "KERING" },
};

test("reloading a changed catalog preserves valid edits by code and initializes the new product", () => {
  const original = deriveClosingDraft(day, edits);
  assert.ok(original.ready);

  const refreshed = { ...day, items: [bread("PISANG", 2), chocolate] };
  const draft = deriveClosingDraft(refreshed, edits);
  assert.deepEqual(draft.selections, [
    { productCode: "PISANG", allocation: emptyAllocation(), targetCode: null },
    ...original.selections,
  ]);
  assert.equal(draft.rows[0].unallocatedUnits, 2);
  assert.equal(draft.ready, false);

  const complete = deriveClosingDraft(refreshed, {
    ...edits, PISANG: { allocation: { ...emptyAllocation(), stored: 2 }, targetCode: null },
  });
  assert.ok(complete.ready);
  assert.deepEqual(complete.units, { stored: 5, processed: 1, redirected: 0, discarded: 0 });
});

test("a stale target or changed stock blocks submission without losing the other choices", () => {
  const noTarget = deriveClosingDraft({ ...day, targets: [] }, edits);
  assert.equal(noTarget.ready, false);
  assert.equal(noTarget.rows[0].needsTarget, true);
  assert.equal(noTarget.selections[0].targetCode, null);
  assert.deepEqual(noTarget.selections[0].allocation, edits.COKELAT.allocation);

  const less = deriveClosingDraft({ ...day, items: [bread("COKELAT", 3)] }, edits);
  assert.equal(less.rows[0].unallocatedUnits, -1);
  assert.equal(less.ready, false);

  const soldOut = deriveClosingDraft({ ...day, items: [bread("COKELAT", 0)] }, edits);
  assert.ok(soldOut.ready);
  assert.deepEqual(soldOut.selections, [{ productCode: "COKELAT", allocation: emptyAllocation(), targetCode: null }]);
});

test("a completed day displays the saved allocation and historical cost instead of open edits", () => {
  const allocation = { ...emptyAllocation(), discarded: 4 };
  const closedDay = { ...day, closed: true, items: [{ ...chocolate, allocation }], wasteCostIdr: 6500 };
  const saved = deriveClosingDraft(closedDay, edits);
  assert.deepEqual(saved.units, allocation);
  assert.equal(saved.wasteCostIdr, 6500);
  assert.equal(deriveClosingDraft({ ...closedDay, wasteCostIdr: null }, edits).wasteCostIdr, null);
});

test("Olah needs a valid target only when units are processed", () => {
  const productCode = chocolate.product.code;
  for (const targetCode of [null, "", "bad code"]) {
    const choice = { ...edits.COKELAT, targetCode };
    assert.equal(deriveClosingDraft(day, { [productCode]: choice }).ready, false);
    assert.equal(parseClosingSelections([{ productCode, ...choice }]), null);
  }

  const stored = { allocation: { ...emptyAllocation(), stored: 4 }, targetCode: "KERING" };
  const draft = deriveClosingDraft(day, { [productCode]: stored });
  assert.ok(draft.ready);
  assert.equal(draft.selections[0].targetCode, null);
  assert.deepEqual(parseClosingSelections([{ productCode, ...stored }]), draft.selections);
});

test("a matching daily total cannot compensate for a deficit on another product", () => {
  const items = [chocolate, bread("PISANG", 2)];
  const draft = deriveClosingDraft({ ...day, items }, {
    COKELAT: { allocation: { ...emptyAllocation(), stored: 3 }, targetCode: null },
    PISANG: { allocation: { ...emptyAllocation(), stored: 2, redirected: 1 }, targetCode: null },
  });
  assert.equal(draft.ready, false);
  assert.equal(draft.incompleteCount, 2);
  assert.deepEqual(draft.rows.map(({ unallocatedUnits }) => unallocatedUnits), [1, -1]);
});
