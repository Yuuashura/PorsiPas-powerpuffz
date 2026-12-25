import type { DryingBatch } from "../../shared/shifts";

const numberFormatter = new Intl.NumberFormat("id-ID");
const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "full",
  timeZone: "UTC",
});
export const formatNumber = (value: number) => numberFormatter.format(value);
export const formatMoney = (value: number) => `Rp${formatNumber(value)}`;
export const formatDate = (isoDay: string) => dateFormatter.format(new Date(isoDay));

export function formatDryingResult(batch: DryingBatch) {
  if (batch.outputPackages !== null) return `${formatNumber(batch.outputPackages)} bungkus`;
  if (batch.outputPieces !== null) return `${formatNumber(batch.outputPieces)} keping (riwayat)`;
  return batch.sourceShift === null ? "Riwayat tanpa hasil" : "Menunggu hasil";
}

export function formatLocalTime(isoTime: string, timeZone: string, withDate = false) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: withDate ? "medium" : undefined, timeStyle: "short", timeZone,
  }).format(new Date(isoTime));
}
