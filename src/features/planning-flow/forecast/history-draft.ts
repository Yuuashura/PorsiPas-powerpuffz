import type { DemandRecord } from "../../../../shared/forecast";

/** A day counts once, so a day of one row is no longer free for the others. */
export const isFreeDay = (day: string, dates: string[], rowId: number) => dates.every((taken, index) => index === rowId || taken !== day);

export function readHistory(fields: FormData, rowIds: number[]): DemandRecord[] {
  return rowIds.map((rowId) => {
    const unmet = fields.get(`unmet-${rowId}`);
    return {
      businessDate: String(fields.get(`date-${rowId}`)),
      soldUnits: Number(fields.get(`sold-${rowId}`)),
      stockout: fields.has(`stockout-${rowId}`),
      unmetUnits: unmet ? Number(unmet) : null,
    };
  });
}
