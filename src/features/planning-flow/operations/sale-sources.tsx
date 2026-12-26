import { useState } from "react";
import { restorePortions, takeFifo, validPortions, type BreadLot, type SaleSources } from "../../../../shared/bread-stock";
import { MAX_OPERATION_UNITS } from "../../../../shared/operations";
import { useConfirmAction } from "../../../components/action-confirmation";
import { QuantityInput } from "../../../components/quantity-field";
import { formatDate, formatLocalTime, formatNumber } from "../../../lib/format";
import { useJsonAction } from "../../../lib/use-json-action";

function sourceName(lot: BreadLot, timezone: string) {
  const date = formatDate(lot.originDate);
  if (lot.source === "legacy") return `Stok tercatat · ${date}`;
  if (lot.source === "opening") return `Stok pagi · ${date}`;
  const hour = formatLocalTime(lot.originAt, timezone);
  return `Produksi ${hour} · ${date}`;
}

export function FifoPreview({ lots, units, timezone }: { lots: BreadLot[]; units: number; timezone: string }) {
  if (!units || !lots.length) return null;
  return (
    <div className="notice">
      <h3>Asal stok FIFO</h3>
      <ul>{takeFifo(lots, units).map(({ lotId, units: count }) => {
        const lot = lots.find(({ id }) => id === lotId);
        return lot && <li key={lotId}>{formatNumber(count)} roti · {sourceName(lot, timezone)}</li>;
      })}</ul>
    </div>
  );
}

function CorrectSale({ sale, lots, endpoint, reload, timezone }: {
  sale: SaleSources["sales"][number]; lots: BreadLot[]; endpoint: string; reload: () => void; timezone: string;
}) {
  const restored = restorePortions(lots, sale.portions).filter(({ availableUnits }) => availableUnits > 0);
  const [counts, setCounts] = useState(() => new Map(sale.portions.map(({ lotId, units }) => [lotId, units])));
  const confirm = useConfirmAction();
  const { send, sending, error } = useJsonAction();
  const [saved, setSaved] = useState(false);
  const portions = [...counts].filter(([, units]) => units > 0).map(([lotId, units]) => ({ lotId, units }));
  const valid = validPortions(restored, portions, sale.units);
  const time = formatLocalTime(sale.recordedAt, timezone);
  return (
    <details className="material-setup">
      <summary>{time} · {formatNumber(sale.units)} roti</summary>
      <form className="operation-editor" onSubmit={async (event) => {
        event.preventDefault();
        if (!valid) return;
        if (!await confirm({
          title: "Simpan koreksi asal penjualan?",
          description: `Asal stok untuk ${formatNumber(sale.units)} roti akan diperbarui sesuai pembagian yang kamu isi.`,
          confirmLabel: "Simpan koreksi",
        })) return;
        if (await send(`${endpoint}/${sale.id}`, { portions }, "PUT")) {
          setSaved(true);
          reload();
        }
      }}>
        {restored.map((lot) => (
          <label className="stacked-field" key={lot.id}>
            {sourceName(lot, timezone)} · {formatNumber(lot.availableUnits)} roti
            <QuantityInput max={Math.min(lot.availableUnits, sale.units, MAX_OPERATION_UNITS)}
              value={counts.get(lot.id) ?? 0} onChange={(event) => {
                setSaved(false);
                setCounts(new Map(counts).set(lot.id, Number(event.target.value)));
              }} />
          </label>
        ))}
        {error && <p className="notice notice--error" role="alert">{error}</p>}
        {saved && !error && <p className="notice notice--success" role="status">Asal penjualan diperbarui.</p>}
        <button type="submit" className="button button--primary" disabled={!valid || sending}>Simpan koreksi asal</button>
      </form>
    </details>
  );
}

export function SaleCorrections({ data, endpoint, reload, timezone }: {
  data: SaleSources; endpoint: string; reload: () => void; timezone: string;
}) {
  if (!data.sales.length) return null;
  return (
    <section className="sale-corrections" aria-label="Koreksi asal penjualan">
      <h2>Koreksi asal stok</h2>
      <p className="muted">Sesuaikan asal fisik roti pada penjualan yang sudah tercatat.</p>
      {data.sales.map((sale) => <CorrectSale key={sale.id} sale={sale} lots={data.lots} endpoint={endpoint} reload={reload} timezone={timezone} />)}
    </section>
  );
}
