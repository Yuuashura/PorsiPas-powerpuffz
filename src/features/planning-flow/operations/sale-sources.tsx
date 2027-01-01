import { useState, type ReactNode } from "react";
import { filledPortions, restorePortions, takeFifo, validPortions, type BreadLot, type RecordedSale, type SaleSources } from "../../../../shared/bread-stock";
import { MAX_RECORDED_UNIT_COUNT } from "../../../../shared/counts";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { TrashCan } from "../../../components/delete-button";
import { QuantityField } from "../../../components/quantity-field";
import { SendButton, SubmitButton } from "../../../components/submit-button";
import { formatDate, formatLocalTime, formatNumber } from "../../../lib/format";
import { useJsonAction } from "../../../components/use-json-action";

function sourceName(lot: BreadLot, timezone: string) {
  const date = formatDate(lot.originDate);
  if (lot.source === "legacy") return `Stok tercatat · ${date}`;
  if (lot.source === "opening") return `Stok pagi · ${date}`;
  const hour = formatLocalTime(lot.originAt, timezone);
  return `Produksi ${hour} · ${date}`;
}

export function FifoPreview({ lots, units, timezone }: { lots: BreadLot[]; units: number; timezone: string }) {
  if (!lots.length) return null;
  return (
    <div className="notice">
      <h3>Asal stok FIFO</h3>
      {/* The box keeps its place while the amount is empty, so the save button does not move under the first digit. */}
      {!units && <p>Isi jumlah untuk melihat asal stok.</p>}
      <ul>{takeFifo(lots, units).map(({ lotId, units: count }) => {
        const lot = lots.find(({ id }) => id === lotId);
        return lot && <li key={lotId}>{formatNumber(count)} roti · {sourceName(lot, timezone)}</li>;
      })}</ul>
    </div>
  );
}

function DeleteSale({ sale, date, checkLater, onDeleted }: {
  sale: RecordedSale; date: string; checkLater: boolean; onDeleted: (message: string) => void;
}) {
  const confirm = useConfirmAction();
  const { send, sending } = useJsonAction();
  const amount = `${formatNumber(sale.units)} roti`;

  async function remove() {
    if (!await confirm({
      title: `Hapus penjualan ${amount}?`,
      description: [
        `${amount} kembali ke stok siap jual.`,
        sale.precedesStockout && "Catatan stok habis dan permintaan yang belum terpenuhi ikut dihapus.",
        "Jika jumlahnya salah, catat lagi dengan angka yang benar.",
      ].filter(Boolean).join(" "),
      confirmLabel: "Hapus penjualan", destructive: true,
    })) return;
    const result = await send<{ stockoutCleared: boolean }>(`/api/operation-days/${date}/sales/${sale.id}`, {}, "DELETE");
    if (result) onDeleted([
      `Penjualan ${amount} dihapus.`,
      result.stockoutCleared && "Catatan stok habis ikut dihapus.",
      checkLater && "Periksa asal stok penjualan setelahnya.",
    ].filter(Boolean).join(" "));
  }

  return (
    <SendButton sending={sending} busyLabel="Menghapus…" onSend={remove}><TrashCan />Hapus penjualan</SendButton>
  );
}

function CorrectSale({ sale, lots, endpoint, reload, timezone, children }: {
  sale: RecordedSale; lots: BreadLot[]; endpoint: string; reload: () => void; timezone: string; children: ReactNode;
}) {
  const restored = restorePortions(lots, sale.portions).filter(({ availableUnits }) => availableUnits > 0);
  const [counts, setCounts] = useState(() => new Map(sale.portions.map(({ lotId, units }) => [lotId, units])));
  const confirm = useConfirmAction();
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  const portions = filledPortions(restored, counts);
  const total = portions.reduce((sum, { units }) => sum + units, 0);
  const totalProblem = total === sale.units ? ""
    : `Jumlah semua asal harus ${formatNumber(sale.units)} roti. Sekarang ${formatNumber(total)}.`;
  const time = formatLocalTime(sale.recordedAt, timezone);
  return (
    <details className="fold animated-details">
      <summary>{time} · {formatNumber(sale.units)} roti</summary>
      <form className="form-stack" onSubmit={async (event) => {
        event.preventDefault();
        if (!validPortions(restored, portions, sale.units)) return;
        if (!await confirm({
          title: "Simpan koreksi asal penjualan?",
          description: `Asal stok untuk ${formatNumber(sale.units)} roti akan diperbarui sesuai pembagian yang kamu isi.`,
          confirmLabel: "Simpan koreksi",
        })) return;
        if (await send(`${endpoint}/${sale.id}`, { portions }, "PUT")) {
          showToast("success", "Asal penjualan diperbarui.");
          reload();
        }
      }}>
        {restored.map((lot, index) => (
          <QuantityField key={lot.id} label={`${sourceName(lot, timezone)} · ${formatNumber(lot.availableUnits)} roti`}
            max={Math.min(lot.availableUnits, sale.units, MAX_RECORDED_UNIT_COUNT)} value={counts.get(lot.id) ?? 0}
            rule={index === restored.length - 1 ? () => totalProblem : undefined}
            onChange={(event) => setCounts(new Map(counts).set(lot.id, Number(event.target.value)))} />
        ))}
        <SubmitButton sending={sending}>Simpan koreksi asal</SubmitButton>
      </form>
      {children}
    </details>
  );
}

export function SaleCorrections({ data, endpoint, reload, timezone, ...deletion }: {
  data: SaleSources; endpoint: string; reload: () => void; timezone: string;
  date: string; onDeleted: (message: string) => void;
}) {
  if (!data.sales.length) return null;
  return (
    <section className="sale-corrections" aria-label="Koreksi penjualan">
      <h2>Koreksi penjualan</h2>
      <p className="muted">Pilih penjualan untuk menyesuaikan asal rotinya, atau hapus jika salah catat.</p>
      {data.sales.map((sale, laterSales) => (
        // A form that starts again when another device moved the bread of this sale.
        <CorrectSale key={`${sale.id} ${JSON.stringify(sale.portions)}`} sale={sale} lots={data.lots} endpoint={endpoint} reload={reload} timezone={timezone}>
          {/* Later sales keep the lots they were given, which can differ from what FIFO would pick without this sale. */}
          <DeleteSale sale={sale} checkLater={laterSales > 0 && data.lots.length > 1} {...deletion} />
        </CorrectSale>
      ))}
    </section>
  );
}
