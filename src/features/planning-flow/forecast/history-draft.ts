import type { DemandRecord } from "../../../../shared/forecast";

/** `id` keeps the fields of one day together when the day above it is taken out. */
export type HistoryRow = { id: number; date: string };

/** Comes after `rows` and shares its id with none of them, so its fields start empty. */
export const newHistoryRow = (rows: HistoryRow[] = []): HistoryRow => ({ id: (rows.at(-1)?.id ?? 0) + 1, date: "" });

/** A day counts once, so a day of one row is no longer free for the others. */
export const isFreeDay = (day: string, rows: HistoryRow[], id: number) => rows.every((row) => row.id === id || row.date !== day);

export function readHistory(fields: FormData, rows: HistoryRow[]): DemandRecord[] {
  return rows.map(({ id, date }) => {
    const unmet = fields.get(`unmet-${id}`);
    return {
      businessDate: date,
      soldUnits: Number(fields.get(`sold-${id}`)),
      stockout: fields.has(`stockout-${id}`),
      unmetUnits: unmet ? Number(unmet) : null,
    };
  });
}
