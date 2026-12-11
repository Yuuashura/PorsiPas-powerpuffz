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
