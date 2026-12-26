import { useState } from "react";
import { FORECAST_HISTORY_DAYS, type DemandRecord } from "../../../../shared/forecast";
import { MAX_OPERATION_UNITS } from "../../../../shared/operations";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useJsonAction } from "../../../lib/use-json-action";

function HistoryFields({ rowId, beforeDate }: { rowId: number; beforeDate: string }) {
  const [stockout, setStockout] = useState(false);
  return (
    <fieldset className="stage-counts history-row">
      <legend>Catatan {rowId + 1}</legend>
      <label className="stacked-field">Tanggal operasional<input name={`date-${rowId}`} type="date" required
        onChange={(event) => event.currentTarget.setCustomValidity(
          event.currentTarget.value >= beforeDate ? "Pilih tanggal sebelum hari ini." : "",
        )} /></label>
      <label className="stacked-field">Terjual (roti)<input name={`sold-${rowId}`} type="number" inputMode="numeric"
        step={1} min={0} max={MAX_OPERATION_UNITS} required /></label>
      <label className="check-field"><input type="checkbox" name={`stockout-${rowId}`} checked={stockout}
        onChange={(event) => setStockout(event.target.checked)} />Stok habis</label>
      {stockout && <label className="stacked-field">Permintaan tambahan (opsional)
        <input name={`unmet-${rowId}`} type="number" inputMode="numeric" step={1} min={0} max={MAX_OPERATION_UNITS}
          placeholder="Kosong jika belum diketahui" />
      </label>}
    </fieldset>
  );
}

function readHistory(fields: FormData, rowIds: number[]): DemandRecord[] {
  return rowIds.map((rowId) => {
    const unmet = fields.get(`unmet-${rowId}`);
    return {
      businessDate: String(fields.get(`date-${rowId}`)),
      soldUnits: Number(fields.get(`sold-${rowId}`)),
      stockout: fields.has(`stockout-${rowId}`),
      unmetUnits: unmet ? Number(unmet) : null,
    };
  });
}

export function HistoryForm({ date, productCode, onSaved }: { date: string; productCode: string; onSaved: () => void }) {
  const confirm = useConfirmAction();
  const { send, sending, error } = useJsonAction();
  const [rowCount, setRowCount] = useState(1);
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState("");
  const rowIds = Array.from({ length: rowCount }, (_, index) => index);

  async function removeLastEntry() {
    if (!await confirm({
      title: "Hapus catatan terakhir dari formulir?",
      description: "Tanggal dan angka yang kamu isi pada baris terakhir akan dihapus dari formulir.",
      confirmLabel: "Hapus baris",
      destructive: true,
    })) return;
    setRowCount((count) => count - 1);
    setMessage("Catatan terakhir dihapus dari formulir.");
  }

  return (
    <details className="panel material-setup animated-details">
      <summary>Masukkan riwayat penjualan awal</summary>
      <form key={revision} className="operation-editor" onSubmit={async (event) => {
        event.preventDefault();
        const history = readHistory(new FormData(event.currentTarget), rowIds);
        if (!await confirm({
          title: "Simpan riwayat penjualan?",
          description: "Entri riwayat awal pada tanggal yang sama akan diperbarui. Aplikasi akan menghitung ulang perkiraan.",
          confirmLabel: "Simpan riwayat",
        })) return;
        setMessage("");
        if (await send(`/api/operation-days/${date}/history`, { productCode, history })) {
          setMessage("Riwayat tersimpan. Perkiraan sudah diperbarui.");
          setRowCount(1);
          setRevision((previous) => previous + 1);
          onSaved();
        }
      }}>
        <p>Isi penjualan pada hari sebelumnya. Hari operasional boleh tidak berurutan.</p>
        {rowIds.map((rowId) => <HistoryFields key={rowId} rowId={rowId} beforeDate={date} />)}
        {error && <p className="notice notice--error" role="alert">{error}</p>}
        {message && <p className="notice notice--success" role="status">{message}</p>}
        <div className="closing-footer">
          {rowCount > 1 && <button className="button button--outline" type="button" disabled={sending}
            onClick={removeLastEntry}>Hapus catatan terakhir</button>}
          {rowCount < FORECAST_HISTORY_DAYS && <button className="button button--outline" type="button" disabled={sending}
            onClick={() => setRowCount(rowCount + 1)}>Tambah tanggal</button>}
          <button className="button button--primary" type="submit" disabled={sending}>Simpan riwayat</button>
        </div>
      </form>
    </details>
  );
}
