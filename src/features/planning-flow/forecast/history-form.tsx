import { useState, type SubmitEvent } from "react";
import { EARLIEST_HISTORY_DATE, FORECAST_HISTORY_DAYS, type DemandForecast } from "../../../../shared/forecast";
import { MAX_RECORDED_UNIT_COUNT } from "../../../../shared/counts";
import { addDays } from "../../../../shared/operations";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { DateField } from "../../../components/date-field";
import { DeleteButton } from "../../../components/delete-button";
import { QuantityField } from "../../../components/quantity-field";
import { SubmitButton } from "../../../components/submit-button";
import { useJsonAction } from "../../../components/use-json-action";
import { formatDayRange } from "../../../lib/format";
import { isFreeDay, newHistoryRow, readHistory, recordedDays, type HistoryRow } from "./history-draft";

/** What this form is for, whether the shop needs it, and the one box that is not clear by itself. */
function HistoryIntro({ product: { name, history } }: { product: DemandForecast }) {
  return (
    <>
      <p>Punya catatan penjualan {name} dari sebelum memakai PorsiPas? Salin ke sini, satu catatan untuk satu hari buka.
        {history.length < FORECAST_HISTORY_DAYS && " Tanggalnya terisi sendiri dari hari terbaru ke belakang. Ubah kalau toko sempat libur."}</p>
      <p>{history.length < FORECAST_HISTORY_DAYS
        ? `Perkiraan otomatis muncul setelah terkumpul ${FORECAST_HISTORY_DAYS} catatan, sekarang ${history.length} dari ${FORECAST_HISTORY_DAYS}. Tidak punya catatan lama? Lewati saja, karena catatannya bertambah setiap kali kamu menutup hari.`
        : `${name} sudah punya ${FORECAST_HISTORY_DAYS} catatan, jadi perkiraannya sudah otomatis. Isi ini hanya untuk menambah hari yang terlewat atau membetulkan riwayat awal.`}</p>
      <div className="notice">
        <h3>Kapan Stok habis dicentang?</h3>
        <p>Saat roti ini habis sebelum toko tutup. Pembeli yang datang sesudahnya tidak kebagian, jadi permintaan hari itu bisa
          lebih besar dari angka terjual.</p>
        <p><strong>Contoh.</strong> 60 terjual, lalu 5 roti lagi masih dicari. Permintaan hari itu 65 roti, dan angka itulah yang dipakai perkiraan.</p>
      </div>
    </>
  );
}

function HistoryFields({ row: { id, date }, rows, beforeDate, sending, changeDate, remove }: {
  row: HistoryRow; rows: HistoryRow[]; beforeDate: string; sending: boolean; changeDate: (date: string) => void; remove: (position: number) => void;
}) {
  const [stockout, setStockout] = useState(false);
  const position = rows.findIndex((row) => row.id === id) + 1;
  return (
    <fieldset className="field-grid history-row">
      <legend>Catatan {position}</legend>
      {rows.length > 1 && <DeleteButton label={`Hapus catatan ${position}`} disabled={sending} onClick={() => remove(position)} />}
      <DateField label="Tanggal operasional" required value={date} min={EARLIEST_HISTORY_DATE} max={addDays(beforeDate, -1)}
        allows={(day) => isFreeDay(day, rows, id)} onChange={changeDate} />
      <QuantityField label="Terjual (roti)" name={`sold-${id}`} max={MAX_RECORDED_UNIT_COUNT} />
      <label className="check-field"><input type="checkbox" name={`stockout-${id}`} checked={stockout}
        onChange={(event) => setStockout(event.target.checked)} />Stok habis sebelum toko tutup</label>
      {stockout && <QuantityField label="Permintaan yang belum terpenuhi (opsional)" name={`unmet-${id}`} max={MAX_RECORDED_UNIT_COUNT}
        required={false} placeholder="Belum diketahui"
        hint="Roti yang masih dicari pembeli setelah habis. Isi 0 jika tidak ada, kosongkan jika tidak tahu." />}
    </fieldset>
  );
}

export function HistoryForm({ date, product, onSaved }: { date: string; product: DemandForecast; onSaved: () => void }) {
  const confirm = useConfirmAction();
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  const knownDays = recordedDays(product);
  const [rows, setRows] = useState(() => [newHistoryRow([], knownDays)]);

  async function remove({ id }: HistoryRow, position: number) {
    if (!await confirm({
      title: `Hapus catatan ${position} dari formulir?`,
      description: "Tanggal dan angka di catatan itu hilang dari formulir. Riwayat yang sudah tersimpan tidak berubah.",
      confirmLabel: "Hapus catatan",
      destructive: true,
    })) return;
    setRows((current) => current.filter((row) => row.id !== id));
    showToast("info", "Catatan dihapus dari formulir.");
  }

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const history = readHistory(new FormData(event.currentTarget), rows);
    const days = history.map(({ businessDate }) => businessDate).sort();
    if (!await confirm({
      title: "Simpan riwayat penjualan?",
      description: `${history.length} catatan untuk ${formatDayRange(days[0], days[days.length - 1])}. Riwayat awal pada tanggal yang sama diperbarui, lalu perkiraannya dihitung ulang.`,
      confirmLabel: "Simpan riwayat",
    })) return;
    if (!await send(`/api/operation-days/${date}/history`, { productCode: product.code, history })) return;
    showToast("success", "Riwayat tersimpan. Perkiraan sudah diperbarui.");
    setRows((current) => [newHistoryRow(current, knownDays)]);
    onSaved();
  }

  return (
    <details className="panel fold animated-details">
      <summary>Masukkan riwayat penjualan awal</summary>
      <form className="form-stack" onSubmit={submit}>
        <HistoryIntro product={product} />
        {rows.map((row) => <HistoryFields key={row.id} row={row} rows={rows} beforeDate={date} sending={sending}
          changeDate={(day) => setRows(rows.map((item) => item === row ? { ...row, date: day } : item))}
          remove={(position) => void remove(row, position)} />)}
        <div className="page-actions">
          {rows.length < FORECAST_HISTORY_DAYS && <button className="button button--outline" type="button" disabled={sending}
            onClick={() => setRows([...rows, newHistoryRow(rows, knownDays)])}>Tambah tanggal</button>}
          <SubmitButton sending={sending}>Simpan riwayat</SubmitButton>
        </div>
      </form>
    </details>
  );
}
