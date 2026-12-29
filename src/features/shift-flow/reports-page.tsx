import { useSearchParams } from "react-router-dom";
import type { ProductionReport, ReportProduct } from "../../../shared/shifts";
import { PageHeading } from "../../components/page-heading";
import { ReportState } from "../../components/page-state";
import { useApiData } from "../../lib/api";
import { formatDate, formatDryingResult, formatNumber } from "../../lib/format";

function BreadTable({ products }: { products: ReportProduct[] }) {
  if (!products.length) return <p className="muted">Belum ada hasil produksi atau hitungan stok.</p>;
  return (
    <table className="operation-table shift-report-table">
      <thead><tr><th scope="col">Jenis roti</th><th scope="col">Dibuat</th><th scope="col">Stok fisik</th>
        <th scope="col">Masuk olahan</th><th scope="col" title="Stok setelah pemilahan">Stok akhir</th></tr></thead>
      <tbody>{products.map((item) => <tr key={item.productCode}>
        <th scope="row">{item.name}</th>
        <td>{formatNumber(item.producedUnits)}</td>
        <td>{item.latestStock === null ? "—" : formatNumber(item.latestStock.physicalUnits)}</td>
        <td>{formatNumber(item.dryingUnits)}</td>
        <td>{item.latestStock === null ? "—" : formatNumber(item.latestStock.carriedUnits)}</td>
      </tr>)}</tbody>
    </table>
  );
}

function DayDetails({ day }: { day: NonNullable<ProductionReport["day"]> }) {
  return (
    <div className="operation-flow">
      <section className="panel">
        <h2>Rekap roti harian (buah)</h2>
        <BreadTable products={day.products} />
      </section>
      {day.shifts.map((shift) => <section className="panel" key={shift.shiftNumber}>
        <h2>Shift {shift.shiftNumber}</h2>
        <p className="muted">{shift.ending === "closing" ? "Closing" : shift.endedAt ? "Serah terima selesai" : "Sedang berjalan"}</p>
        <BreadTable products={shift.products} />
      </section>)}
      {day.legacyProducts.length > 0 && <section className="panel">
        <h2>Riwayat produksi dari alur sebelumnya (buah)</h2>
        <BreadTable products={day.legacyProducts} />
      </section>}
      <div className="dashboard-notes">
        <section className="panel">
          <h2>Bahan baku (gram)</h2>
          {day.materials.length ? <table className="operation-table shift-report-table">
            <thead><tr><th scope="col">Bahan</th><th scope="col">Masuk</th><th scope="col">Dipakai</th></tr></thead>
            <tbody>{day.materials.map((item) => <tr key={item.materialCode}>
              <th scope="row">{item.name}</th><td>{formatNumber(item.receivedGrams)}</td>
              <td>{item.usedGrams === null ? "—" : formatNumber(item.usedGrams)}</td>
            </tr>)}</tbody>
          </table> : <p className="muted">Belum ada penerimaan atau pemakaian.</p>}
        </section>
        <section className="panel">
          <h2>Hasil roti kering</h2>
          {day.batches.length ? <ul className="stock-history">
            {day.batches.map((batch) => <li key={batch.id}>
              <strong>{batch.sourceShift === null ? "Riwayat olahan" : `Olahan shift ${batch.sourceShift}`}</strong>
              <span>{formatDryingResult(batch)}</span>
            </li>)}
          </ul> : <p className="muted">Belum ada roti masuk olahan.</p>}
        </section>
      </div>
    </div>
  );
}

function ReportForDate({ selectedDate, onSelectDate }: { selectedDate: string; onSelectDate: (date: string) => void }) {
  const query = selectedDate ? `?date=${encodeURIComponent(selectedDate)}` : "";
  const { data: report, error, reload } = useApiData<ProductionReport>(`/api/reports${query}`);
  return (
    <>
      <PageHeading title="Laporan produksi" description="Hasil pembuatan roti, hitungan shift, pemakaian bahan, dan hasil olahan."
        actions={!!report?.dates.length && <label className="stacked-field">
          Tanggal laporan
          <select value={report.day?.businessDate ?? ""} onChange={(event) => onSelectDate(event.target.value)}>
            {!report.day && <option value="">Pilih tanggal</option>}
            {report.dates.map((date) => <option key={date} value={date}>{formatDate(date)}</option>)}
          </select>
        </label>} />
      {error || !report ? <ReportState error={error} retry={reload} dated={selectedDate !== ""} /> : report.day
        ? <DayDetails day={report.day} /> : <p className="state-panel">Belum ada catatan untuk tanggal ini.</p>}
    </>
  );
}

export function ReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedDate = searchParams.get("date") ?? "";
  return <ReportForDate key={selectedDate} selectedDate={selectedDate}
    onSelectDate={(date) => setSearchParams({ date })} />;
}
