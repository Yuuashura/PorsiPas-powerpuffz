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

export type OperationDay = {
  businessDate: string;
  closed: boolean;
  products: DayProduct[];
};

export type MorningCount = { productCode: string; units: number };

export function dayAfter(businessDate: string) {
  const day = new Date(businessDate);
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}

/** After a closed day comes the next one, or today when the shop did not open in between. ISO dates sort as text. */
export function openableDays(closedDate: string, today: string) {
  const next = dayAfter(closedDate);
  return today > next ? [next, today] : [next];
}
