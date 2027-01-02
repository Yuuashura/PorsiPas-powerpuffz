import { useMemo } from "react";
import type { DemandForecast, DemandRecord } from "../../../../shared/forecast";
import { OperationalChart } from "../../../components/operational-chart";
import { ProductIdentity } from "../../../components/product-identity";
import { formatDate, formatNumber } from "../../../lib/format";

const shortDate = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" });

/** What a stock-out adds to the sales of that day. A day that did not sell out adds nothing. */
function describeStockout(stockout: DemandRecord["stockout"], unmetUnits: DemandRecord["unmetUnits"]) {
  if (!stockout) return [];
  return [unmetUnits === null ? "Yang belum terpenuhi tidak diketahui" : `${formatNumber(unmetUnits)} belum terpenuhi`];
}

export function DemandHistory({ product }: { product: DemandForecast }) {
  const { history, wma } = product;
  const points = useMemo(() => history.map(({ businessDate, soldUnits, demandUnits, stockout, unmetUnits, incomplete, weight }) => {
    const [day, month] = shortDate.format(new Date(businessDate)).split(" ");
    return {
      label: [day, incomplete ? `${month}*` : month],
      title: formatDate(businessDate),
      units: demandUnits,
      tone: incomplete ? "muted" as const : undefined,
      notes: [
        ...(stockout ? [`${formatNumber(soldUnits)} terjual`, ...describeStockout(stockout, unmetUnits)] : []),
        ...(wma === null ? [] : [`Bobot WMA ${weight}`]),
      ],
    };
  }), [history, wma]);
  return (
    <section className="panel forecast-history" aria-labelledby="forecast-history-title">
      <ProductIdentity product={product} />
      <h2 id="forecast-history-title">Riwayat permintaan</h2>
      {history.length ? (
        <>
          <OperationalChart label={`Grafik riwayat permintaan ${product.name} dalam jumlah roti`} points={points} />
          {history.some(({ incomplete }) => incomplete) && <p className="muted chart-note">
            Tanda * berarti roti habis sebelum toko tutup, dan jumlah yang masih dicari pembeli tidak diketahui. Angkanya baru yang terjual.
          </p>}
          <details className="chart-breakdown animated-details">
            <summary>Rincian penjualan dan permintaan</summary>
            <dl>
              {history.map(({ businessDate, soldUnits, demandUnits, stockout, unmetUnits, incomplete, weight }) => (
                <div key={businessDate}>
                  <dt><time dateTime={businessDate}>{formatDate(businessDate)}</time></dt>
                  <dd>
                    <strong>{incomplete ? "Minimal " : ""}{formatNumber(demandUnits)} roti permintaan</strong>
                    {wma !== null && <span className="muted"> · Bobot WMA {weight}</span>}
                  </dd>
                  <dd className="muted">{[`${formatNumber(soldUnits)} terjual`, ...describeStockout(stockout, unmetUnits)].join(" · ")}</dd>
                </div>
              ))}
            </dl>
          </details>
        </>
      ) : <p className="notice">Belum ada riwayat operasional untuk produk ini.</p>}
    </section>
  );
}
