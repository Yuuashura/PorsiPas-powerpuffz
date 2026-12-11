import { useRef, useState, type FormEvent } from "react";
import {
  isStockGrams, MAX_STOCK_GRAMS, MAX_STOCK_NOTE_LENGTH, stockAfterAdjustment,
  type AdjustmentKind, type MaterialStock, type StockAdjustment,
} from "../../../shared/inventory";
import { apiRequest } from "../../lib/api";
import { formatNumber } from "../../lib/format";
import { notifyMaterialStockChange } from "../../lib/material-stock-change";

export function StockAdjustmentForm({ material, onSaved, reload }: {
  material: MaterialStock; onSaved: (message: string) => void; reload: () => void;
}) {
  const pending = useRef(false);
  const [kind, setKind] = useState<AdjustmentKind>("receipt");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [id, setId] = useState(() => crypto.randomUUID());
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const correcting = kind === "correction";
  const grams = Number(quantity);
  const next = stockAfterAdjustment(material.stockGrams, kind, grams);
  const validQuantity = quantity !== "" && isStockGrams(grams) && isStockGrams(next) && next !== material.stockGrams;
  const canSave = validQuantity && (!correcting || note.trim().length > 0);

  function chooseAction(action: AdjustmentKind) {
    setKind(action);
    setQuantity("");
    setNote("");
    setError("");
    setId(crypto.randomUUID());
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || pending.current) return;
    pending.current = true;
    setSending(true);
    setError("");
    const fields = { id, materialCode: material.code, grams, note: note.trim() };
    const adjustment: StockAdjustment = correcting
      ? { ...fields, kind, expectedGrams: material.stockGrams }
      : { ...fields, kind };
    try {
      await apiRequest("/api/inventory/adjustments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(adjustment),
      });
      setQuantity("");
      setNote("");
      setId(crypto.randomUUID());
      notifyMaterialStockChange();
      onSaved(`${correcting ? "Koreksi stok" : "Bahan masuk"} untuk ${material.name} tersimpan.`);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Perubahan stok belum dapat disimpan.");
    } finally {
      pending.current = false;
      setSending(false);
    }
  }

  return (
    <section className="panel stock-editor" aria-labelledby="stock-edit-title">
      <h2 id="stock-edit-title">Ubah stok {material.name}</h2>
      <p className="muted">Stok tercatat {formatNumber(material.stockGrams)} g</p>
      <form className="operation-editor" onSubmit={submit} aria-busy={sending}>
        <fieldset className="stock-editor__actions" disabled={sending}>
          <legend className="sr-only">Jenis perubahan stok</legend>
          <label><input type="radio" name="stock-action" checked={!correcting} onChange={() => chooseAction("receipt")} />Tambah bahan</label>
          <label><input type="radio" name="stock-action" checked={correcting} onChange={() => chooseAction("correction")} />Koreksi stok</label>
        </fieldset>
        <label htmlFor="stock-quantity">{correcting ? "Jumlah stok fisik (gram)" : "Jumlah bahan masuk (gram)"}</label>
        <div className="quantity-input">
          <input id="stock-quantity" type="number" inputMode="numeric" min={correcting ? 0 : 1}
            max={correcting ? MAX_STOCK_GRAMS : MAX_STOCK_GRAMS - material.stockGrams} step={1}
            required disabled={sending} value={quantity} onChange={(event) => setQuantity(event.target.value)} />
          <span aria-hidden="true">g</span>
        </div>
        <label htmlFor="stock-note">{correcting ? "Alasan koreksi" : "Catatan (opsional)"}</label>
        <input id="stock-note" className="stock-note-input" required={correcting} disabled={sending}
          maxLength={MAX_STOCK_NOTE_LENGTH} value={note} onChange={(event) => setNote(event.target.value)} />
        <div className="notice" role="status">
          {validQuantity ? <p><strong>Stok setelah disimpan {formatNumber(next)} g.</strong></p>
            : <p>{correcting ? "Masukkan jumlah yang dihitung secara fisik. Isi 0 jika bahan habis."
              : "Jumlah yang diterima akan ditambahkan ke stok tercatat."}</p>}
        </div>
        {error && (
          <div className="notice notice--error" role="alert">
            <p>{error}</p>
            <button className="text-action" type="button" onClick={() => { setError(""); reload(); }}>Muat ulang stok</button>
          </div>
        )}
        <button className="button button--primary" type="submit" disabled={!canSave || sending}>
          {sending ? "Menyimpan…" : correcting ? "Simpan koreksi" : "Simpan bahan masuk"}
        </button>
      </form>
    </section>
  );
}
