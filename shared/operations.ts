import type { Product } from "./contracts";
export { isRecordedUnitCount as isOperationCount, MAX_RECORDED_UNIT_COUNT as MAX_OPERATION_UNITS } from "./shifts";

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
