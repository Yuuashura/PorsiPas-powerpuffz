import { useMemo } from "react";
import { Link } from "react-router-dom";
import { dailyWaste, type DayReport } from "../../../../shared/reports";
import { closingActions, type Allocation, type ClosingItem } from "../../../../shared/closing";
import { OperationalChart } from "../../../components/operational-chart";
import { ProductIdentity } from "../../../components/product-identity";
import { formatDate, formatMoney, formatNumber } from "../../../lib/format";
import { QuantityCell } from "../quantity-cell";

export const costLabel = (costIdr: number | null) => costIdr === null ? "biaya belum tersedia" : formatMoney(costIdr);

function SurplusChart({ outcomes, remaining }: { outcomes: Allocation; remaining: number }) {
  const points = useMemo(() => closingActions.map(({ key, label, summary }) => ({
    label,
    title: summary,
    units: outcomes[key],
    tone: key === "discarded" ? "waste" as const : undefined,
  })), [outcomes]);
  return <OperationalChart label="Grafik pembagian sisa roti" points={points} orientation="horizontal" maximum={remaining} />;
}

function SurplusCells({ remaining, units }: { remaining: number; units: Allocation }) {
  return (
    <>
      <QuantityCell label="Sisa" value={remaining} />
      {closingActions.map(({ key, label }) => <QuantityCell key={key} label={label} value={units[key]} />)}
    </>
  );
}

/** The bread with the most waste comes first, because that is where a smaller plan helps. */
function SurplusPerProduct({ items, outcomes, remaining }: { items: ClosingItem[]; outcomes: Allocation; remaining: number }) {
  const rows = items.flatMap(({ product, remainingUnits, allocation }) => allocation && remainingUnits ? [{ product, remainingUnits, allocation }] : [])
    .sort((first, second) => second.allocation.discarded - first.allocation.discarded || second.remainingUnits - first.remainingUnits);
  return (
    <table className="operation-table card-table" role="table" aria-labelledby="waste-analysis-title">
      <thead><tr><th scope="col">Produk</th><th scope="col">Sisa</th>{closingActions.map(({ key, label }) => <th scope="col" key={key}>{label}</th>)}</tr></thead>
      <tbody role="rowgroup">
        {rows.map(({ product, remainingUnits, allocation }) => (
          <tr role="row" key={product.code}>
            <th scope="row" role="rowheader"><ProductIdentity product={product} /></th>
            <SurplusCells remaining={remainingUnits} units={allocation} />
          </tr>
        ))}
        <tr role="row"><th scope="row" role="rowheader">Semua roti</th><SurplusCells remaining={remaining} units={outcomes} /></tr>
      </tbody>
    </table>
  );
}

function WasteAmount({ units, costIdr }: { units: number; costIdr: number | null }) {
  return <span>{formatNumber(units)} roti · {costLabel(costIdr)}</span>;
}

/** Where the waste of this day comes from and what its material cost. A day without waste has nothing to list. */
function WasteSources({ items, waste, failedBatchCostIdr, closed }: {
  items: ClosingItem[]; waste: ReturnType<typeof dailyWaste>; failedBatchCostIdr: number; closed: boolean;
}) {
  if (!waste.units && !failedBatchCostIdr) return null;
  return (
    <>
      <h3>Asal limbah hari ini</h3>
      <ul className="stock-history">
        {items.filter(({ morningWasteUnits }) => morningWasteUnits > 0).map(({ product, morningWasteUnits, morningWasteCostIdr }) =>
          <li key={product.code}><strong>{product.name}, tidak layak saat pagi</strong>
            <WasteAmount units={morningWasteUnits} costIdr={morningWasteCostIdr} /></li>)}
        {failedBatchCostIdr > 0 && <li><strong>Produksi gagal, tidak ada roti yang jadi</strong><span>Bahan {formatMoney(failedBatchCostIdr)}</span></li>}
        <li><strong>Dibuang saat tutup hari</strong>{closed ? <WasteAmount {...waste.closing} /> : <span>Belum tutup hari</span>}</li>
      </ul>
    </>
  );
}

/** Nothing has been sorted yet. The latest closed day shows what will stand here. */
function NothingSorted({ closed, latest }: { closed: boolean; latest?: DayReport["recentDays"][number] }) {
  if (closed) return <p className="notice">Tidak ada roti sisa pada hari ini.</p>;
  return (
    <div className="notice">
      <p>Hari masih berjalan. Pemilahan muncul setelah tutup hari.</p>
      {latest && <Link to={`/laporan?tanggal=${latest.businessDate}`}>Lihat {formatDate(latest.businessDate)}</Link>}
    </div>
  );
}

/** What happened to the bread that was left. Surplus is not waste until someone throws it away. */
export function WasteAnalysis({ report, remaining }: { report: DayReport; remaining: number }) {
  const { day, outcomes, recentDays, failedBatchCostIdr } = report;
  const sources = <WasteSources items={day.items} waste={dailyWaste(report)} failedBatchCostIdr={failedBatchCostIdr} closed={day.closed} />;
  return (
    <section className="panel form-stack" aria-labelledby="waste-analysis-title">
      <h2 id="waste-analysis-title">Waste Analysis</h2>
      <p className="muted">Surplus belum tentu terbuang. Sisa yang disimpan, diolah, atau dialihkan tidak dihitung sebagai limbah.</p>
      {day.closed && remaining > 0 ? (
        <div className="two-column-layout">
          <SurplusPerProduct items={day.items} outcomes={outcomes} remaining={remaining} />
          <div className="form-stack"><SurplusChart outcomes={outcomes} remaining={remaining} />{sources}</div>
        </div>
      ) : (
        <>
          <NothingSorted closed={day.closed} latest={recentDays[0]} />
          {sources}
        </>
      )}
    </section>
  );
}
