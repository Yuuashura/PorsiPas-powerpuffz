import {
  emptyAllocation, estimateWasteCostIdr, evaluateClosingItem, isClosingAllocation, totalAllocations,
  type ClosingChoice, type ClosingData, type ClosingSelection,
} from "../../../../shared/closing";

export type ClosingEdits = Partial<Record<string, ClosingChoice>>;

export function deriveClosingDraft(day: ClosingData, edits: ClosingEdits) {
  const rows = day.items.map((item) => {
    const edit = !day.closed && item.remainingUnits > 0 ? edits[item.product.code] : undefined;
    const choice = edit ?? { allocation: item.allocation ?? emptyAllocation(), targetCode: item.targetCode };
    const row = evaluateClosingItem(item, choice, day.targets);
    return !day.closed && row.needsTarget ? { ...row, targetCode: null } : row;
  });

  const selections: ClosingSelection[] = rows.map(({ product, allocation, targetCode }) => ({
    productCode: product.code, allocation, targetCode,
  }));
  const incompleteCount = day.closed ? 0 : rows.filter(({ allocation, unallocatedUnits, needsTarget }) =>
    !isClosingAllocation(allocation) || unallocatedUnits !== 0 || needsTarget).length;
  return {
    rows: rows.filter(({ remainingUnits }) => remainingUnits > 0),
    selections,
    units: totalAllocations(rows),
    remainingUnits: rows.reduce((total, row) => total + row.remainingUnits, 0),
    wasteCostIdr: day.closed ? day.wasteCostIdr ?? null : estimateWasteCostIdr(rows),
    incompleteCount,
    ready: !day.closed && incompleteCount === 0,
  };
}

export type ClosingDraft = ReturnType<typeof deriveClosingDraft>;
