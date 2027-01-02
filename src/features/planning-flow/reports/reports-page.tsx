import { Link, useSearchParams } from "react-router-dom";
import type { ProcessedBatch } from "../../../../shared/processed-stock";
import { dailyWaste, type DayReport, type ReportData } from "../../../../shared/reports";
import { DateSelect } from "../../../components/date-field";
import { PageHeading } from "../../../components/page-heading";
import { ReportState, StatePanel } from "../../../components/page-state";
import { ProductIdentity } from "../../../components/product-identity";
import { useApiData } from "../../../lib/api";
import { formatNumber } from "../../../lib/format";
import { DayCounts } from "../day-counts";
import { MaterialUsage } from "../material-usage";
import { QuantityCell } from "../quantity-cell";
import { RecentDays } from "./recent-days";
import { describeServed } from "./served";
import { costLabel, WasteAnalysis } from "./waste-analysis";

function PlanAndResults({ day, planned }: Pick<DayReport, "day" | "planned">) {
  return (
    <section className="panel" aria-labelledby="report-products">
      <h2 id="report-products">Rencana dan realisasi</h2>
      <table className="operation-table card-table" role="table" aria-labelledby="report-products">
        <thead><tr><th scope="col">Produk</th><th scope="col">Rencana</th><th scope="col">Stok pagi</th><th scope="col">Jadi</th><th scope="col">Terjual</th><th scope="col">Sisa</th></tr></thead>
        <tbody role="rowgroup">{day.items.map(({ product, morningUnits, producedUnits, soldUnits, remainingUnits }) => (
          <tr role="row" key={product.code}>
            <th scope="row" role="rowheader"><ProductIdentity product={product} /></th>
            <QuantityCell label="Rencana" value={planned[product.code]} />
            <QuantityCell label="Stok pagi" value={morningUnits} />
            <QuantityCell label="Jadi" value={producedUnits} />
            <QuantityCell label="Terjual" value={soldUnits} />
            <QuantityCell label="Sisa" value={remainingUnits} />
          </tr>
        ))}</tbody>
      </table>
    </section>
  );
}

function describeOutput({ inputs, outputUnits, unit }: ProcessedBatch) {
  if (outputUnits === null) return "Menunggu hasil";
  if (outputUnits) return `Hasil ${formatNumber(outputUnits)} ${unit}`;
  return `Gagal, ${formatNumber(inputs.reduce((sum, { units }) => sum + units, 0))} roti tidak menjadi olahan`;
}

function ProcessedResults({ processedBatches, processedExits }: Pick<DayReport, "processedBatches" | "processedExits">) {
  return (
    <section className="panel form-stack">
      <h2>Hasil dan stok keluar olahan</h2>
      {!processedBatches.length && !processedExits.length && <p className="muted">Belum ada catatan olahan pada hari ini.</p>}
      {processedBatches.length > 0 && <ul className="stock-history">{processedBatches.map((batch) => (
        <li key={batch.id}><Link to={`/roti-kering?batch=${encodeURIComponent(batch.id)}`}>{batch.productName}</Link>
          <span>{describeOutput(batch)}</span>
        </li>
      ))}</ul>}
      {processedExits.length > 0 && <ul className="stock-history">{processedExits.map(({ productCode, name, unit, soldUnits, otherUnits }) =>
        <li key={productCode}><strong>{name}</strong>
          <span>Terjual {formatNumber(soldUnits)} {unit} · Keluar lain {formatNumber(otherUnits)} {unit}</span>
        </li>)}</ul>}
    </section>
  );
}

/** The day in a row of numbers. How many buyers were served is only known once the day is closed. */
function summarize({ day, outcomes, recentDays, failedBatchCostIdr }: DayReport, waste: ReturnType<typeof dailyWaste>, remaining: number) {
  const breads = (units: number) => `${formatNumber(units)} roti`;
  const [result] = recentDays;
  return [
    ...day.closed ? [{ label: "Terpenuhi", value: describeServed(result), detail: `dari permintaan ${result.incomplete ? "minimal " : ""}${breads(result.demandUnits)}` }] : [],
    { label: "Terjual", value: breads(day.items.reduce((sum, item) => sum + item.soldUnits, 0)), detail: "penjualan tercatat" },
    { label: day.closed ? "Surplus" : "Belum terjual", value: breads(remaining), detail: day.closed ? "belum tentu terbuang" : "hari masih berjalan" },
    { label: "Diolah", value: breads(outcomes.processed), detail: "roti sumber olahan" },
    { label: "Dibuang", value: breads(waste.units), detail: `${costLabel(waste.costIdr)}${failedBatchCostIdr ? ", termasuk produksi gagal" : ""}` },
  ];
}

function DayResults({ report }: { report: DayReport | null }) {
  if (!report) return <StatePanel>Belum ada laporan untuk tanggal ini.</StatePanel>;
  const { day, planned, processedBatches, processedExits, recentDays } = report;
  const remaining = day.items.reduce((sum, item) => sum + item.remainingUnits, 0);
  return (
    <>
      <DayCounts counts={summarize(report, dailyWaste(report), remaining)} />
      <div className="two-column-layout">
        <PlanAndResults day={day} planned={planned} />
        <MaterialUsage items={day.materialUsage} />
      </div>
      <WasteAnalysis report={report} remaining={remaining} />
      <RecentDays days={recentDays} />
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
      <PageHeading title="Laporan & Waste Analysis" description="Lihat penjualan, sisa produksi, pengolahan, dan limbah aktual." />
      {!data ? state : (
        <div className="operation-flow">
          {data.dates.length > 0 && <DateSelect label="Tanggal operasional" dates={data.dates} asked={date} onChange={(day) => setSearch({ tanggal: day })} />}
          {loading || error ? state : <DayResults report={data.report} />}
        </div>
      )}
    </>
  );
}
