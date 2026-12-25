import { catalogCode } from "../shared/catalog";
import { isIntegerInRange, MAX_POSTGRES_INTEGER } from "../shared/counts";
import { isStockGrams } from "../shared/inventory";
import { isRecordedUnitCount, type MaterialUse, type ShiftStock, type ShiftSubmission } from "../shared/shifts";
import { isOperationId } from "./http";

export function isShiftNumberParameter(value: string) {
  return /^[1-9]\d*$/.test(value) && isIntegerInRange(Number(value), 1, MAX_POSTGRES_INTEGER);
}

function parseStockCounts(values: unknown, isDayClosing: boolean): ShiftStock[] | null {
  if (!Array.isArray(values)) return null;
  const counts = new Map<string, ShiftStock>();
  for (const row of values) {
    const code: unknown = row?.productCode;
    const physicalUnits: unknown = row?.physicalUnits;
    const dryingUnits: unknown = isDayClosing ? physicalUnits : row?.dryingUnits;
    if (typeof code !== "string" || !catalogCode.test(code) || counts.has(code)
      || !isRecordedUnitCount(physicalUnits) || !isRecordedUnitCount(dryingUnits) || dryingUnits > physicalUnits) return null;
    counts.set(code, { productCode: code, physicalUnits, dryingUnits });
  }
  return [...counts.values()].sort((a, b) => a.productCode.localeCompare(b.productCode));
}

function parseUsage(values: unknown): MaterialUse[] | null {
  if (!Array.isArray(values)) return null;
  const usage = new Map<string, MaterialUse>();
  for (const row of values) {
    const code: unknown = row?.materialCode;
    const usedGrams: unknown = row?.usedGrams;
    if (typeof code !== "string" || !catalogCode.test(code) || usage.has(code) || !isStockGrams(usedGrams)) return null;
    usage.set(code, { materialCode: code, usedGrams });
  }
  return [...usage.values()].sort((a, b) => a.materialCode.localeCompare(b.materialCode));
}

export function parseShiftSubmission(body: Partial<ShiftSubmission>): ShiftSubmission | null {
  const { id, ending, revision } = body;
  if (!isOperationId(id) || !isIntegerInRange(revision, 0, MAX_POSTGRES_INTEGER)
    || (ending !== "handover" && ending !== "closing")) return null;
  const counts = parseStockCounts(body.counts, ending === "closing");
  const usage = ending === "closing" ? parseUsage(body.usage) : [];
  if (!counts || !usage) return null;
  return { id: id.toLowerCase(), ending, revision, counts, usage };
}
