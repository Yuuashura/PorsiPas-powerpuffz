import type { PricedMaterial } from "./inventory";
import type { ProcessedStockUnit } from "./processed-stock";
import type { Product } from "./contracts";
import { isRecordedUnitCount } from "./shifts";

export const productKinds = ["Manis", "Gurih", "Olahan"] as const;
export const catalogCode = /^[A-Z0-9][A-Z0-9\x2d]{0,19}$/;
export const MAX_PHOTO_BYTES = 512 * 1024;

export function normalizeCatalogCode(value: unknown) {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

export function isCatalogCode(value: unknown): value is string {
  return typeof value === "string" && catalogCode.test(value);
}

export function isCatalogName(value: string) {
  return value.length > 0 && value.length <= 80;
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
  if (recipe.some(({ materialCode }) => !prices.has(materialCode))) return null;
  return recipe.reduce((total, { materialCode, gramsPerTray }) => total + gramsPerTray * (prices.get(materialCode) ?? 0) / 1000, 0);
}
export type CatalogProduct = Product & { unitsPerTray: number; recipe: RecipeLine[]; stockUnit: ProcessedStockUnit | null };
export type PlanningCatalogData = { products: CatalogProduct[]; materials: PricedMaterial[] };
export type PlanningProductInput = ProductInput & {
  unitsPerTray: number; recipe: RecipeLine[]; openingUnits: number;
  openingCostIdr: number | null; stockUnit: ProcessedStockUnit | null;
};
