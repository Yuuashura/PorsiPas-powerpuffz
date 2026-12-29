import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { dailyWaste, type DayReport, type ReportData } from "../../../../shared/reports";
import { closingActions, type ClosingItem } from "../../../../shared/closing";
import { OperationalChart } from "../../../components/operational-chart";
import { PageHeading } from "../../../components/page-heading";
import { ReportState } from "../../../components/page-state";
import { ProductIdentity } from "../../../components/product-identity";
import { useApiData } from "../../../lib/api";
import { formatDate, formatMoney, formatNumber } from "../../../lib/format";
import { DayCounts } from "../day-counts";
import { MaterialUsage } from "../material-usage";
import { QuantityCell } from "../quantity-cell";
import { RecentDays } from "./recent-days";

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
      <details className="chart-breakdown animated-details">
        <summary>Rincian pemilahan</summary>
        <dl>{points.map(({ title, units }) => (
          <div key={title}><dt>{title}</dt><dd>{formatNumber(units)} roti</dd></div>
        ))}</dl>
      </details>
    </>
  );
}

const costLabel = (costIdr: number | null) => costIdr === null ? "biaya belum tersedia" : formatMoney(costIdr);

function WasteAmount({ units, costIdr }: { units: number; costIdr: number | null }) {
  return <span>{formatNumber(units)} roti · {costLabel(costIdr)}</span>;
}

/** Only needed when part of the waste comes from the morning check. The summary above already covers closing alone. */
function WasteSources({ items, waste, closed }: { items: ClosingItem[]; waste: ReturnType<typeof dailyWaste>; closed: boolean }) {
  if (!waste.morning.units) return null;
  return (
    <section className="panel operation-editor">
      <h2>Asal roti yang dibuang</h2>
      <ul className="stock-history">
        {items.filter(({ morningWasteUnits }) => morningWasteUnits > 0).map(({ product, morningWasteUnits, morningWasteCostIdr }) =>
          <li key={product.code}><strong>{product.name}, tidak layak saat pagi</strong>
            <WasteAmount units={morningWasteUnits} costIdr={morningWasteCostIdr} /></li>)}
        <li><strong>Pemilahan tutup hari</strong>{closed ? <WasteAmount {...waste.closing} /> : <span>Belum tutup hari</span>}</li>
      </ul>
    </section>
  );
}

function PlanAndResults({ day, planned }: Pick<DayReport, "day" | "planned">) {
  return (
    <section className="panel" aria-labelledby="report-products">
      <h2 id="report-products">Rencana dan realisasi</h2>
      <table className="operation-table card-table" role="table" aria-labelledby="report-products">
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
  );
}

function ProcessedResults({ processedBatches, processedExits }: Pick<DayReport, "processedBatches" | "processedExits">) {
  return (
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
  );
}

function DayResults({ report }: { report: DayReport | null }) {
  if (!report) return <p className="state-panel">Belum ada laporan untuk tanggal ini.</p>;
  const { day, planned, outcomes, processedBatches, processedExits, recentDays } = report;
  const waste = dailyWaste(report);
  const sold = day.items.reduce((sum, item) => sum + item.soldUnits, 0);
  const remaining = day.items.reduce((sum, item) => sum + item.remainingUnits, 0);
  const counts = [
    { label: "Terjual", units: sold, detail: "penjualan tercatat" },
    { label: "Surplus", units: remaining, detail: "sebelum pemilahan" },
    { label: "Diolah", units: outcomes.processed, detail: "roti sumber olahan" },
    { label: "Dibuang", units: waste.units, detail: costLabel(waste.costIdr) },
  ];
  return (
    <>
      <DayCounts counts={counts} />
      <div className="two-column-layout">
        <PlanAndResults day={day} planned={planned} />
        <section className="panel operation-editor">
          <h2>Ke mana sisa roti?</h2>
          {day.closed ? <SurplusChart outcomes={outcomes} remaining={remaining} />
            : <p className="notice">Hari masih berjalan. Pemilahan muncul setelah tutup hari.</p>}
        </section>
      </div>
      <RecentDays days={recentDays} />
      <WasteSources items={day.items} waste={waste} closed={day.closed} />
      <MaterialUsage items={day.materialUsage} />
      <ProcessedResults processedBatches={processedBatches} processedExits={processedExits} />
    </>
  );
}

export function ReportsPage() {
  const [search, setSearch] = useSearchParams();
  const date = search.get("tanggal");
  const { data, error, loading, reload } = useApiData<ReportData>(date ? `/api/reports/${encodeURIComponent(date)}` : "/api/reports");
  const state = <ReportState error={error} retry={reload} dated={date !== null} />;
  return (
    <>
      <PageHeading title="Laporan operasional" description="Lihat penjualan, sisa produksi, pengolahan, dan limbah aktual." />
      {!data ? state : (
        <div className="operation-flow">
          {data.dates.length > 0 && <div className="forecast-selector">
            <label htmlFor="report-date">Tanggal operasional</label>
            <select id="report-date" value={date ?? data.dates[0]} onChange={(event) => setSearch({ tanggal: event.target.value })}>
              {date && !data.dates.includes(date) && <option value={date}>{date}</option>}
              {data.dates.map((day) => <option key={day} value={day}>{formatDate(day)}</option>)}
            </select>
          </div>}
          {loading || error ? state : <DayResults report={data.report} />}
        </div>
      )}
    </>
  );
}
