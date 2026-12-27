import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { DayReport, ReportData } from "../../../../shared/reports";
import { closingActions } from "../../../../shared/closing";
import { OperationalChart } from "../../../components/operational-chart";
import { PageState } from "../../../components/page-state";
import { ProductIdentity } from "../../../components/product-identity";
import { useApiData } from "../../../lib/api";
import { formatDate, formatMoney, formatNumber } from "../../../lib/format";
import { MaterialUsage } from "../material-usage";
import { QuantityCell } from "../quantity-cell";

function SurplusChart({ outcomes, remaining }: { outcomes: DayReport["outcomes"]; remaining: number }) {
  const points = useMemo(() => closingActions.map(({ key, label, summary }) => ({
    label,
    title: summary,
    units: outcomes[key],
    tone: key === "discarded" ? "waste" as const : undefined,
  })), [outcomes]);

  if (remaining === 0) return <p className="notice">Tidak ada roti sisa pada hari ini.</p>;

  return (
    <>
      <OperationalChart label="Grafik pembagian sisa roti" points={points} orientation="horizontal" maximum={remaining} />
      <details className="chart-breakdown">
        <summary>Rincian pemilahan</summary>
        <dl>{points.map(({ title, units }) => (
          <div key={title}><dt>{title}</dt><dd>{formatNumber(units)} roti</dd></div>
        ))}</dl>
      </details>
    </>
  );
}

function DayResults({ report }: { report: DayReport }) {
  const { day, planned, outcomes, wasteCostIdr, processedBatches, processedExits } = report;
  const sold = day.items.reduce((sum, item) => sum + item.soldUnits, 0);
  const remaining = day.items.reduce((sum, item) => sum + item.remainingUnits, 0);
  const numbers = [
    { label: "Terjual", units: sold, detail: "penjualan tercatat" },
    { label: "Surplus", units: remaining, detail: "sebelum pemilahan" },
    { label: "Diolah", units: outcomes.processed, detail: "roti sumber olahan" },
    { label: "Dibuang", units: outcomes.discarded, detail: wasteCostIdr === null ? "biaya belum tersedia" : formatMoney(wasteCostIdr) },
  ];
  return (
    <>
      <dl className="panel closing-counts" aria-label="Ringkasan laporan">
        {numbers.map(({ label, units, detail }) => <div key={label}><dt>{label}</dt><dd>{formatNumber(units)} roti</dd><dd className="muted">{detail}</dd></div>)}
      </dl>
      <div className="two-column-layout">
        <section className="panel" aria-labelledby="report-products">
          <h2 id="report-products">Rencana dan realisasi</h2>
          <table className="operation-table report-table" role="table" aria-labelledby="report-products">
            <thead><tr><th scope="col">Produk</th><th scope="col">Rencana</th><th scope="col">Jadi</th><th scope="col">Terjual</th><th scope="col">Sisa</th></tr></thead>
            <tbody role="rowgroup">{day.items.map(({ product, producedUnits, soldUnits, remainingUnits }) => (
              <tr role="row" key={product.code}>
                <th scope="row" role="rowheader"><ProductIdentity product={product} /></th>
                <QuantityCell label="Rencana" value={planned[product.code]} />
                <QuantityCell label="Jadi" value={producedUnits} />
                <QuantityCell label="Terjual" value={soldUnits} />
                <QuantityCell label="Sisa" value={remainingUnits} />
              </tr>
            ))}</tbody>
          </table>
        </section>
        <section className="panel operation-editor">
          <h2>Ke mana sisa roti?</h2>
          {day.closed ? <SurplusChart outcomes={outcomes} remaining={remaining} />
            : <p className="notice">Hari masih berjalan. Pemilahan muncul setelah tutup hari.</p>}
        </section>
      </div>
      <MaterialUsage items={day.materialUsage} />
      <section className="panel operation-editor">
        <h2>Hasil dan stok keluar olahan</h2>
        {!processedBatches.length && !processedExits.length && <p className="muted">Belum ada catatan olahan pada hari ini.</p>}
        {processedBatches.length > 0 && <ul className="stock-history">{processedBatches.map((batch) => (
          <li key={batch.id}><Link to={`/roti-kering?batch=${encodeURIComponent(batch.id)}`}>{batch.productName}</Link>
            <span>{batch.outputUnits === null ? "Menunggu hasil" : `Hasil ${formatNumber(batch.outputUnits)} ${batch.unit}`}</span>
          </li>
        ))}</ul>}
        {processedExits.length > 0 && <ul className="stock-history">{processedExits.map(({ productCode, name, unit, soldUnits, otherUnits }) =>
          <li key={productCode}><strong>{name}</strong>
            <span>Terjual {formatNumber(soldUnits)} {unit} · Keluar lain {formatNumber(otherUnits)} {unit}</span>
          </li>)}</ul>}
      </section>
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
