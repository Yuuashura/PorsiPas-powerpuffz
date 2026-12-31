import type { DayOutcome } from "../../../../shared/reports";

const percentage = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 1 });

/** The share of the demand that was met, rounded down. 100% only stands where every known buyer was served. */
export function describeServed({ soldUnits, demandUnits, incomplete }: DayOutcome) {
  if (demandUnits === 0) return incomplete ? "Belum diketahui" : "Tidak ada pembeli";
  const share = percentage.format(Math.floor(1000 * soldUnits / demandUnits) / 1000);
  if (!incomplete) return share;
  // More was asked for than anyone noted, so the known demand gives the best case.
  return soldUnits < demandUnits ? `Paling tinggi ${share}` : "Belum diketahui";
}
