import { EARLIEST_HISTORY_DATE, FORECAST_HISTORY_DAYS, type DemandRecord } from "../../../../shared/forecast";
import { addDays } from "../../../../shared/operations";

/** `id` keeps the fields of one day together when the day above it is taken out. */
export type HistoryRow = { id: number; date: string };

/** The days that are taken. Once all seven records are there, older days may have one too, so then nothing is known for sure. */
export const recordedDays = ({ history, firstDay }: { history: DemandRecord[]; firstDay: string }) =>
  history.length < FORECAST_HISTORY_DAYS ? [firstDay, ...history.map(({ businessDate }) => businessDate)] : [];

/**
 * Comes after `rows` and shares its id with none of them, so its fields start empty. Old sales are copied day by day, so the date
 * goes on one day before the oldest of `knownDays` and `rows`. Without known days nothing can be suggested.
 */
export function newHistoryRow(rows: HistoryRow[], knownDays: string[]): HistoryRow {
  const id = (rows.at(-1)?.id ?? 0) + 1;
  if (!knownDays.length) return { id, date: "" };
  const [oldest] = [...knownDays, ...rows.flatMap(({ date }) => date || [])].sort();
  const date = addDays(oldest, -1);
  return { id, date: date < EARLIEST_HISTORY_DATE ? "" : date };
}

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
