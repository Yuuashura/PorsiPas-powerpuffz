import { catalogCode } from "../shared/catalog";
import { isStockGrams } from "../shared/inventory";
import { isBreadCount, type MaterialUse, type ShiftStock, type ShiftSubmission } from "../shared/shifts";

export function validOperationId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value);
}

export function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function parseCounts(values: unknown, closing: boolean): ShiftStock[] | null {
  if (!Array.isArray(values)) return null;
  const counts = new Map<string, ShiftStock>();
  for (const row of values) {
    const code: unknown = row?.productCode;
    const physicalUnits: unknown = row?.physicalUnits;
    const dryingUnits: unknown = closing ? physicalUnits : row?.dryingUnits;
    if (typeof code !== "string" || !catalogCode.test(code) || counts.has(code)
      || !isBreadCount(physicalUnits) || !isBreadCount(dryingUnits) || dryingUnits > physicalUnits) return null;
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
  if (!validOperationId(id) || !isStockGrams(revision) || (ending !== "handover" && ending !== "closing")) return null;
  const counts = parseCounts(body.counts, ending === "closing");
  const usage = ending === "closing" ? parseUsage(body.usage) : [];
  if (!counts || !usage) return null;
  return { id: id.toLowerCase(), ending, revision, counts, usage };
}
