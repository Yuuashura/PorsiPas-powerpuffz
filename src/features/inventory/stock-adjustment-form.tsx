import { useState, type FormEvent } from "react";
import {
  isStockGrams, MAX_STOCK_GRAMS, MAX_STOCK_NOTE_LENGTH, stockAfterAdjustment,
  type AdjustmentKind, type MaterialStock, type StockAdjustment,
} from "../../../shared/inventory";
import { useConfirmAction } from "../../components/action-confirmation";
import { QuantityInput } from "../../components/quantity-field";
import { formatNumber } from "../../lib/format";
import { useJsonAction } from "../../lib/use-json-action";

export function StockAdjustmentForm({ material, onSaved, reload }: {
  material: MaterialStock; onSaved: (message: string) => void; reload: () => void;
}) {
  const confirm = useConfirmAction();
  const { send, sending, error, clearError } = useJsonAction();
  const [adjustmentKind, setAdjustmentKind] = useState<AdjustmentKind>("receipt");
  const [quantityInput, setQuantityInput] = useState("");
  const [note, setNote] = useState("");
  const [adjustmentId, setAdjustmentId] = useState(() => crypto.randomUUID());
  const isCorrection = adjustmentKind === "correction";
  const requestedGrams = Number(quantityInput);
  const resultingStockGrams = stockAfterAdjustment(material.stockGrams, adjustmentKind, requestedGrams);
  const hasValidQuantity = quantityInput !== "" && isStockGrams(requestedGrams)
    && isStockGrams(resultingStockGrams) && resultingStockGrams !== material.stockGrams;
  const canSave = hasValidQuantity && (!isCorrection || note.trim().length > 0);

  function resetFields() {
    setQuantityInput("");
    setNote("");
    setAdjustmentId(crypto.randomUUID());
  }

  function chooseAdjustment(nextAdjustment: AdjustmentKind) {
    setAdjustmentKind(nextAdjustment);
    resetFields();
    clearError();
  }

  async function submitAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave) return;
    const adjustmentFields = { id: adjustmentId, materialCode: material.code, grams: requestedGrams, note: note.trim() };
    const adjustment: StockAdjustment = isCorrection
      ? { ...adjustmentFields, kind: adjustmentKind, expectedGrams: material.stockGrams }
      : { ...adjustmentFields, kind: adjustmentKind };
    if (isCorrection && !await confirm({
      title: `Simpan koreksi stok ${material.name}?`,
      description: `Stok tercatat berubah dari ${formatNumber(material.stockGrams)} g menjadi ${formatNumber(resultingStockGrams)} g.`,
      confirmLabel: "Simpan koreksi",
    })) return;
    if (!await send("/api/inventory/adjustments", adjustment)) return;
    resetFields();
    onSaved(`${isCorrection ? "Koreksi stok" : "Bahan masuk"} untuk ${material.name} tersimpan.`);
  }

  return (
    <section className="panel stock-editor" aria-labelledby="stock-edit-title">
      <h2 id="stock-edit-title">Ubah stok {material.name}</h2>
      <p className="muted">Stok tercatat {formatNumber(material.stockGrams)} g</p>
      <form className="operation-editor" onSubmit={submitAdjustment} aria-busy={sending}>
        <fieldset className="stock-editor__actions" disabled={sending}>
          <legend className="sr-only">Jenis perubahan stok</legend>
          <label><input type="radio" name="stock-action" checked={!isCorrection} onChange={() => chooseAdjustment("receipt")} />Terima dari gudang pusat</label>
          <label><input type="radio" name="stock-action" checked={isCorrection} onChange={() => chooseAdjustment("correction")} />Koreksi stok</label>
        </fieldset>
        <label htmlFor="stock-quantity">{isCorrection ? "Jumlah stok fisik (gram)" : "Jumlah bahan masuk (gram)"}</label>
        <div className="quantity-input">
          <QuantityInput id="stock-quantity" min={isCorrection ? 0 : 1}
            max={isCorrection ? MAX_STOCK_GRAMS : MAX_STOCK_GRAMS - material.stockGrams}
            required disabled={sending} value={quantityInput} onChange={(event) => setQuantityInput(event.target.value)} />
          <span aria-hidden="true">g</span>
        </div>
        <label htmlFor="stock-note">{isCorrection ? "Alasan koreksi" : "Catatan (opsional)"}</label>
        <input id="stock-note" className="stock-note-input" required={isCorrection} disabled={sending}
          maxLength={MAX_STOCK_NOTE_LENGTH} value={note} onChange={(event) => setNote(event.target.value)} />
        <div className="notice" role="status">
          {hasValidQuantity ? <p><strong>Stok setelah disimpan {formatNumber(resultingStockGrams)} g.</strong></p>
            : <p>{isCorrection ? "Masukkan jumlah yang dihitung secara fisik. Isi 0 jika bahan habis."
              : "Jumlah yang diterima akan ditambahkan ke stok tercatat."}</p>}
        </div>
        {error && (
          <div className="notice notice--error" role="alert">
            <p>{error}</p>
            <button className="text-action" type="button" onClick={() => { clearError(); reload(); }}>Muat ulang stok</button>
          </div>
        )}
        <button className="button button--primary" type="submit" disabled={!canSave || sending}>
          {sending ? "Menyimpan…" : isCorrection ? "Simpan koreksi" : "Simpan bahan masuk"}
        </button>
      </form>
    </section>
  );
}
