import { useState, type SubmitEvent } from "react";
import { EARLIEST_HISTORY_DATE, FORECAST_HISTORY_DAYS } from "../../../../shared/forecast";
import { MAX_RECORDED_UNIT_COUNT } from "../../../../shared/counts";
import { addDays } from "../../../../shared/operations";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { DateField } from "../../../components/date-field";
import { QuantityField } from "../../../components/quantity-field";
import { SubmitButton } from "../../../components/submit-button";
import { useJsonAction } from "../../../components/use-json-action";
import { isFreeDay, readHistory } from "./history-draft";

function HistoryFields({ rowId, dates, changeDate, beforeDate }: {
  rowId: number; dates: string[]; changeDate: (date: string) => void; beforeDate: string;
}) {
  const [stockout, setStockout] = useState(false);
  return (
    <fieldset className="field-grid history-row">
      <legend>Catatan {rowId + 1}</legend>
      <DateField label="Tanggal operasional" name={`date-${rowId}`} required value={dates[rowId]} min={EARLIEST_HISTORY_DATE} max={addDays(beforeDate, -1)}
        allows={(day) => isFreeDay(day, dates, rowId)} onChange={changeDate} />
      <QuantityField label="Terjual (roti)" name={`sold-${rowId}`} max={MAX_RECORDED_UNIT_COUNT} />
      <label className="check-field"><input type="checkbox" name={`stockout-${rowId}`} checked={stockout}
        onChange={(event) => setStockout(event.target.checked)} />Stok habis</label>
      {stockout && <QuantityField label="Permintaan tambahan (opsional)" name={`unmet-${rowId}`} max={MAX_RECORDED_UNIT_COUNT}
        required={false} placeholder="Kosong jika belum diketahui" />}
    </fieldset>
  );
}

function HistoryActions({ rows, sending, add, removeLast }: { rows: number; sending: boolean; add: () => void; removeLast: () => void }) {
  return (
    <div className="page-actions">
      {rows > 1 && <button className="button button--outline" type="button" disabled={sending} onClick={removeLast}>Hapus catatan terakhir</button>}
      {rows < FORECAST_HISTORY_DAYS && <button className="button button--outline" type="button" disabled={sending} onClick={add}>Tambah tanggal</button>}
      <SubmitButton sending={sending}>Simpan riwayat</SubmitButton>
    </div>
  );
}

export function HistoryForm({ date, productCode, onSaved }: { date: string; productCode: string; onSaved: () => void }) {
  const confirm = useConfirmAction();
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  const [dates, setDates] = useState([""]);
  const [revision, setRevision] = useState(0);
  const rowIds = dates.map((_date, index) => index);

  async function removeLastEntry() {
    if (!await confirm({
      title: "Hapus catatan terakhir dari formulir?",
      description: "Tanggal dan angka yang kamu isi pada baris terakhir akan dihapus dari formulir.",
      confirmLabel: "Hapus baris",
      destructive: true,
    })) return;
    setDates((current) => current.slice(0, -1));
    showToast("info", "Catatan terakhir dihapus dari formulir.");
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const history = readHistory(new FormData(event.currentTarget), rowIds);
    if (!await confirm({
      title: "Simpan riwayat penjualan?",
      description: "Entri riwayat awal pada tanggal yang sama akan diperbarui. Aplikasi akan menghitung ulang perkiraan.",
      confirmLabel: "Simpan riwayat",
    })) return;
    if (!await send(`/api/operation-days/${date}/history`, { productCode, history })) return;
    showToast("success", "Riwayat tersimpan. Perkiraan sudah diperbarui.");
    setDates([""]);
    setRevision((previous) => previous + 1);
    onSaved();
  }

  return (
    <details className="panel fold animated-details">
      <summary>Masukkan riwayat penjualan awal</summary>
      <form key={revision} className="form-stack" onSubmit={submit}>
        <p>Isi penjualan pada hari sebelumnya. Hari operasional boleh tidak berurutan.</p>
        {rowIds.map((rowId) => <HistoryFields key={rowId} rowId={rowId} dates={dates} beforeDate={date}
          changeDate={(value) => setDates(dates.map((item, index) => index === rowId ? value : item))} />)}
        <HistoryActions rows={dates.length} sending={sending} add={() => setDates([...dates, ""])} removeLast={removeLastEntry} />
      </form>
    </details>
  );
}
