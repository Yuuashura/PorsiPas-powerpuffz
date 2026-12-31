const numberFormatter = new Intl.NumberFormat("id-ID");
const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "full",
  timeZone: "UTC",
});
const shortDateFormatter = new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const mediumDateFormatter = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "UTC" });
const monthFormatter = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
export const formatNumber = (value: number) => numberFormatter.format(value);
export const formatMoney = (value: number) => `Rp${formatNumber(value)}`;
export const formatDate = (isoDay: string) => dateFormatter.format(new Date(isoDay));
export const formatShortDate = (isoDay: string) => shortDateFormatter.format(new Date(isoDay));
export const formatMediumDate = (isoDay: string) => mediumDateFormatter.format(new Date(isoDay));
export const formatMonth = (isoDay: string) => monthFormatter.format(new Date(isoDay));
export const formatWeekday = (isoDay: string, weekday: "short" | "long") => new Intl.DateTimeFormat("id-ID", { weekday, timeZone: "UTC" }).format(new Date(isoDay));

/** One day stands alone, and two days are written as "Rab, 30 Des sampai Jum, 1 Jan". */
export const formatDayRange = (firstDay: string, lastDay: string) =>
  firstDay === lastDay ? formatShortDate(firstDay) : `${formatShortDate(firstDay)} sampai ${formatShortDate(lastDay)}`;

const twoDigits = (value: number) => String(value).padStart(2, "0");

/** 45 seconds is "0:45" and two hours is "2:00:00". */
export function formatCountdown(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const clock = `${minutes % 60}:${twoDigits(seconds % 60)}`;
  return minutes < 60 ? clock : `${Math.floor(minutes / 60)}:${clock.padStart(5, "0")}`;
}

export function formatLocalTime(isoTime: string, timeZone: string, withDate = false) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: withDate ? "medium" : undefined, timeStyle: "short", timeZone,
  }).format(new Date(isoTime));
}
