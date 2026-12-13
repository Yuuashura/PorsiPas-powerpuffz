import { Link, useSearchParams } from "react-router-dom";
import type { DayReport, ReportData } from "../../../shared/reports";
import { closingActions } from "../../../shared/closing";
import { PageState } from "../../components/page-state";
import { ProductIdentity } from "../../components/product-identity";
import { useApiData } from "../../lib/api";
import { formatDate, formatMoney, formatNumber } from "../../lib/format";

function DayResults({ report }: { report: DayReport }) {
  const { day, planned, outcomes, wasteCostIdr, outputPieces, batchId } = report;
  const sold = day.items.reduce((sum, item) => sum + item.soldUnits, 0);
  const remaining = day.items.reduce((sum, item) => sum + item.remainingUnits, 0);
  const numbers = [
    { label: "Terjual", units: sold, detail: "penjualan tercatat" },
    { label: "Surplus", units: remaining, detail: "sebelum pemilahan" },
    { label: "Diolah", units: outcomes.processed, detail: outputPieces === null ? "hasil belum dikonfirmasi" : `menjadi ${formatNumber(outputPieces)} keping` },
    { label: "Dibuang", units: outcomes.discarded, detail: wasteCostIdr === null ? "biaya belum tersedia" : formatMoney(wasteCostIdr) },
  ];
  return (
    <>
      <dl className="panel closing-counts" aria-label="Ringkasan laporan">
        {numbers.map(({ label, units, detail }) => <div key={label}><dt>{label}</dt><dd>{formatNumber(units)} roti</dd><dd className="muted">{detail}</dd></div>)}
      </dl>
      <div className="sales-layout">
        <section className="panel" aria-labelledby="report-products">
          <h2 id="report-products">Rencana dan realisasi</h2>
          <table className="operation-table report-table" aria-labelledby="report-products">
            <thead><tr><th scope="col">Produk</th><th scope="col">Rencana</th><th scope="col">Jadi</th><th scope="col">Terjual</th><th scope="col">Sisa</th></tr></thead>
            <tbody>{day.items.map(({ product, producedUnits, soldUnits, remainingUnits }) => (
              <tr key={product.code}><th scope="row"><ProductIdentity product={product} /></th>
                <td>{planned[product.code] === undefined ? "—" : formatNumber(planned[product.code])}</td>
                <td>{formatNumber(producedUnits)}</td><td>{formatNumber(soldUnits)}</td><td>{formatNumber(remainingUnits)}</td>
              </tr>
            ))}</tbody>
          </table>
        </section>
        <section className="panel operation-editor">
          <h2>Ke mana sisa roti?</h2>
          {day.closed ? (
            <ul className="report-outcomes">
              {closingActions.map(({ key, summary }) => <li key={key} data-outcome={key}>
                <label><span>{summary}</span><strong>{formatNumber(outcomes[key])} roti</strong>
                  <meter min={0} max={Math.max(remaining, 1)} value={outcomes[key]} />
                </label>
              </li>)}
            </ul>
          ) : <p className="notice">Hari masih berjalan. Pemilahan muncul setelah tutup hari.</p>}
          {batchId && <Link className="button button--outline" to={`/roti-kering?batch=${encodeURIComponent(batchId)}`}>Lihat catatan olahan</Link>}
        </section>
      </div>
    </>
  );
}

export function ReportsPage() {
  const [search, setSearch] = useSearchParams();
  const date = search.get("tanggal");
  const { data, error, reload } = useApiData<ReportData>(date ? `/api/reports/${encodeURIComponent(date)}` : "/api/reports");
  return (
    <>
      <header className="page-heading"><div><h1>Laporan operasional</h1><p>Lihat penjualan, sisa produksi, pengolahan, dan limbah aktual.</p></div></header>
      {error || !data ? <PageState error={error} retry={reload} /> : (
        <div className="operation-flow">
          {data.dates.length > 0 && <div className="forecast-selector">
            <label htmlFor="report-date">Tanggal operasional</label>
            <select id="report-date" value={date ?? data.dates[0]} onChange={(event) => setSearch({ tanggal: event.target.value })}>
              {date && !data.dates.includes(date) && <option value={date}>{date}</option>}
              {data.dates.map((day) => <option key={day} value={day}>{formatDate(day)}</option>)}
            </select>
          </div>}
          {data.report ? <DayResults report={data.report} /> : <p className="state-panel">Belum ada laporan untuk tanggal ini.</p>}
        </div>
      )}
    </>
  );
}
