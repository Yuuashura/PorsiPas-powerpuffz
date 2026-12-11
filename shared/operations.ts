import type { Product } from "./contracts";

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
export const MAX_OPERATION_UNITS = 1_000_000;

export function isOperationCount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_OPERATION_UNITS;
}

export function isOperationId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);
}
