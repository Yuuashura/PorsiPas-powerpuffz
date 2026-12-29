export const PAGE_SIZE = 20;

export type Page<Row> = { rows: Row[]; page: number; pages: number };

/** Reads a page number from an address. A missing one is the first page, and anything unusable is null. */
export function parsePage(value: unknown) {
  if (value === undefined || value === null) return 1;
  return typeof value === "string" && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : null;
}
