const numberFormatter = new Intl.NumberFormat("id-ID");
const dateFormatter = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "full",
  timeZone: "UTC",
});
const currencyFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  maximumFractionDigits: 0,
});

export const formatNumber = (value: number) => numberFormatter.format(value);
export const formatDate = (isoDay: string) => dateFormatter.format(new Date(isoDay));
export const formatMoney = (value: number) => currencyFormatter.format(value);

export function formatLocalTime(isoTime: string, timeZone: string, withDate = false) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: withDate ? "medium" : undefined, timeStyle: "short", timeZone,
  }).format(new Date(isoTime));
}
