import { EARLIEST_HISTORY_DATE, type DemandRecord } from "../../../../shared/forecast";

/** Compares only with earlier rows, so of two equal dates the later one is marked. ISO dates sort as text. */
export function historyDateProblem(date: string, earlierDates: string[], beforeDate: string) {
  if (!date) return "";
  if (date >= beforeDate) return "Pilih tanggal sebelum hari operasional ini.";
  if (date < EARLIEST_HISTORY_DATE) return "Periksa tahunnya. Riwayat paling awal tahun 2000.";
  return earlierDates.includes(date) ? "Tanggal ini sudah diisi di catatan sebelumnya." : "";
}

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
