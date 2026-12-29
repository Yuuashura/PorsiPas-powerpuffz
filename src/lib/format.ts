import type { DryingBatch } from "../../shared/shifts";

const numberFormatter = new Intl.NumberFormat("id-ID");
const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "full",
  timeZone: "UTC",
});
export const formatNumber = (value: number) => numberFormatter.format(value);
export const formatMoney = (value: number) => `Rp${formatNumber(value)}`;
export const formatDate = (isoDay: string) => dateFormatter.format(new Date(isoDay));

const twoDigits = (value: number) => String(value).padStart(2, "0");

/** 45 seconds is "0:45" and two hours is "2:00:00". */
export function formatCountdown(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const clock = `${minutes % 60}:${twoDigits(seconds % 60)}`;
  return minutes < 60 ? clock : `${Math.floor(minutes / 60)}:${clock.padStart(5, "0")}`;
}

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
