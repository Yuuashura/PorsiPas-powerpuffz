import type { Product } from "./contracts";
import type { MaterialStock } from "./inventory";

export const productKinds = ["Manis", "Gurih", "Olahan"] as const;
export const catalogCode = /^[A-Z0-9][A-Z0-9\x2d]{0,19}$/;
export const MAX_PHOTO_BYTES = 512 * 1024;
export const MAX_UNITS_PER_TRAY = 1000;

export type RecipeLine = { materialCode: string; gramsPerTray: number };
export type CatalogProduct = Product & { unitsPerTray: number; recipe: RecipeLine[] };
export type CatalogData = { products: CatalogProduct[]; materials: MaterialStock[] };
export type ProductInput = {
  code: string; name: string; variety: string; kind: Product["kind"];
  unitsPerTray: number; photoData?: string; recipe: RecipeLine[]; openingUnits: number;
};
