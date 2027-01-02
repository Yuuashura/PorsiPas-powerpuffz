import { Link } from "react-router-dom";
import { allocatedUnits, closingActions, totalMorningWaste, type Allocation, type ClosingData, type ClosingItem } from "../../../../shared/closing";
import { formatMoney, formatNumber } from "../../../lib/format";
import { DayCounts } from "../day-counts";
import type { ClosingDraft } from "./closing-draft";

const countedUnits = [
  { key: "morningUnits", label: "Stok pagi", detail: "layak jual" },
  { key: "producedUnits", label: "Produksi aktual", detail: "selesai dibuat" },
  { key: "soldUnits", label: "Terjual", detail: "selama hari ini" },
  { key: "remainingUnits", label: "Sisa tercatat", detail: "setelah penjualan" },
] as const;

export function ClosingCounts({ items }: { items: ClosingItem[] }) {
  return <DayCounts counts={countedUnits.map(({ key, ...count }) =>
    ({ ...count, value: `${formatNumber(items.reduce((total, item) => total + item[key], 0))} roti` }))} />;
}

export function ClosingSummary({ units, wasteCostIdr, items }: { units: Allocation; wasteCostIdr: number | null; items: ClosingItem[] }) {
  const morningWaste = totalMorningWaste(items);
  return (
    <aside className="panel closing-summary" aria-labelledby="closing-summary-title">
      <h2 id="closing-summary-title">Sisa hari ini</h2>
      <dl>
        {closingActions.map(({ key, summary }) => (
          <div key={key} data-action={key}><dt>{summary}</dt><dd>{formatNumber(units[key])} roti</dd></div>
        ))}
      </dl>
      <p className="muted">Biaya bahan yang terbuang</p>
      <strong>{wasteCostIdr === null ? "Biaya belum lengkap" : formatMoney(wasteCostIdr)}</strong>
      <p className="muted">{formatNumber(units.discarded)} roti dicatat sebagai dibuang.</p>
      {morningWaste.units > 0 && <p className="muted">
        {formatNumber(morningWaste.units)} roti tidak layak jual saat pagi sudah tercatat terpisah.
      </p>}
      {units.processed > 0 && <p className="muted">Catat hasil sesuai satuan produk setelah pengolahan selesai.</p>}
    </aside>
  );
}

export function ClosingStatus({ draft, day }: { draft: ClosingDraft; day: ClosingData }) {
  const { incompleteCount, units, remainingUnits } = draft;
  if (incompleteCount > 0) {
    return (
      <div className="notice" role="status">
        <h3>Periksa kembali {formatNumber(incompleteCount)} produk</h3>
        <p>Jumlah pilihan {formatNumber(allocatedUnits(units))} roti. Sisa tercatat {formatNumber(remainingUnits)} roti.</p>
        <p>Roti di toko berbeda dari sisa tercatat? Betulkan dulu di <Link to="/penjualan">Catat penjualan</Link> atau <Link to="/stok-pagi">Periksa stok pagi</Link>.</p>
        {units.processed > 0 && !day.targets.length && <Link to="/produk/tambah">Daftarkan produk olahan</Link>}
      </div>
    );
  }

  return (
    <div className="notice notice--success" role="status">
      <h3>{day.closed ? "Hari sudah ditutup" : "Pemilahan lengkap"}</h3>
      {units.stored > 0 && <p>Periksa kembali roti yang disimpan besok pagi.</p>}
    </div>
  );
}
