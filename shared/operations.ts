import type { Product } from "./contracts";
export { isRecordedUnitCount as isOperationCount, MAX_RECORDED_UNIT_COUNT as MAX_OPERATION_UNITS } from "./shifts";

export type DayProduct = Product & {
  unitsPerTray: number;
  openingUnits: number;
  morningUnits: number;
  morningConfirmed: boolean;
  producedUnits: number;
  soldUnits: number;
  availableUnits: number;
  stockout: boolean;
  unmetUnits: number | null;
};

export type OperationDay = {
  businessDate: string;
  closed: boolean;
  products: DayProduct[];
};

export type MorningCount = { productCode: string; units: number };
