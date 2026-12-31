import { materialCostIdr, type PricedMaterial } from "./inventory";
import type { ProcessedStockUnit } from "./processed-stock";
import type { Product } from "./contracts";
import { isRecordedUnitCount } from "./counts";

export const productKinds = ["Manis", "Gurih", "Olahan"] as const;
const catalogCode = /^[A-Z0-9][A-Z0-9\x2d]{0,19}$/;
export const MAX_PHOTO_BYTES = 512 * 1024;

export function normalizeCatalogCode(value: unknown) {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

export function isCatalogCode(value: unknown): value is string {
  return typeof value === "string" && catalogCode.test(value);
}

export type CatalogData = { products: Product[] };
export type ProductInput = Pick<Product, "code" | "name" | "kind" | "variety"> & { photoData?: string };

export const MAX_UNITS_PER_TRAY = 1000;
export const MAX_RECIPE_LINES = 40;

export type RecipeLine = { materialCode: string; gramsPerTray: number };

export function isRecipeGramsPerTray(value: unknown): value is number {
  return isRecordedUnitCount(value) && value > 0;
}

export function estimateRecipeCostIdr(recipe: RecipeLine[], materials: PricedMaterial[]) {
  if (!recipe.length || recipe.some((line) => !line.materialCode || !isRecipeGramsPerTray(line.gramsPerTray))) return null;
  const prices = new Map(materials.map(({ code, costPerKgIdr }) => [code, costPerKgIdr]));
  return materialCostIdr(recipe.map(({ materialCode, gramsPerTray }) => ({ grams: gramsPerTray, costPerKgIdr: prices.get(materialCode) })));
}
export type CatalogProduct = Product & { unitsPerTray: number; recipe: RecipeLine[]; stockUnit: ProcessedStockUnit | null; version: string };
export type PlanningCatalogData = { products: CatalogProduct[]; materials: PricedMaterial[] };
export type PlanningProductInput = ProductInput & {
  unitsPerTray: number; recipe: RecipeLine[]; openingUnits: number;
  openingCostIdr: number | null; stockUnit: ProcessedStockUnit | null;
  /** The product as the form was opened with. The server refuses the form once the product has changed. */
  version?: string;
};
