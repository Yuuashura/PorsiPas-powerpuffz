import type { Product } from "./contracts";

export const productKinds = ["Manis", "Gurih", "Olahan"] as const;
export const catalogCode = /^[A-Z0-9][A-Z0-9\x2d]{0,19}$/;
export const MAX_PHOTO_BYTES = 512 * 1024;

export function normalizeCatalogCode(value: unknown) {
  return typeof value === "string" ? value.trim().toUpperCase() : "";
}

export type CatalogData = { products: Product[] };
export type ProductInput = Pick<Product, "code" | "name" | "kind" | "variety"> & { photoData?: string };
