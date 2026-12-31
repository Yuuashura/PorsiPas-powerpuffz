import type { Product } from "./contracts";

export type DayProduct = Product & {
  unitsPerTray: number;
  openingUnits: number;
  /** The opening stock was stored at the last closing. Otherwise staff typed it in with a new product. */
  carriedOver: boolean;
  morningUnits: number;
  morningConfirmed: boolean;
  producedUnits: number;
  soldUnits: number;
  availableUnits: number;
  stockout: boolean;
  unmetUnits: number | null;
  planClosed: boolean;
};

/** Stored bread that did not pass the morning check. A lower count of typed-in stock is a correction, not waste. */
export function unfitUnits({ openingUnits, carriedOver }: Pick<DayProduct, "openingUnits" | "carriedOver">, fitUnits: number) {
  return carriedOver ? openingUnits - fitUnits : 0;
}

/** Nobody can have sold bread that was not there, or counted more than was stored. */
export function morningCountLimits({ openingUnits, producedUnits, soldUnits }: Pick<DayProduct, "openingUnits" | "producedUnits" | "soldUnits">) {
  return { min: Math.max(0, soldUnits - producedUnits), max: openingUnits };
}

/**
 * Bread that turns up later means that the shop had not sold out. Buyers who left without bread, as noted by staff, stay noted.
 * A lower count can mean that the shop did sell out, without anyone noting it. What is noted already stays.
 */
export function stockoutAfterCount(
  { morningUnits, producedUnits, soldUnits, stockout, unmetUnits }: Pick<DayProduct, "morningUnits" | "producedUnits" | "soldUnits" | "stockout" | "unmetUnits">,
  units: number,
) {
  if (units > morningUnits) return unmetUnits ? "kept" : "cleared";
  const soldOut = soldUnits > 0 && units + producedUnits === soldUnits;
  return soldOut && !stockout ? "noted" : "kept";
}

export type OperationDay = {
  businessDate: string;
  closed: boolean;
  products: DayProduct[];
};

export type MorningCount = { productCode: string; units: number };

/** A day that exists, written as 2026-12-30. */
export function isBusinessDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const businessDate = new Date(value);
  return Number.isFinite(businessDate.getTime()) && businessDate.toISOString().slice(0, 10) === value;
}

export const addDays = (day: string, count: number) => new Date(Date.parse(day) + count * 86_400_000).toISOString().slice(0, 10);

export const dayAfter = (businessDate: string) => addDays(businessDate, 1);

/** The date a shop reads on its own wall calendar. */
export const todayIn = (timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date());

/** After a closed day comes the next one, or today when the shop did not open in between. ISO dates sort as text. */
export function openableDays(closedDate: string, today: string) {
  const next = dayAfter(closedDate);
  return today > next ? [next, today] : [next];
}
