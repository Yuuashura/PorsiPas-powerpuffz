import { useState, type FormEvent } from "react";
import { stockNoteProblem } from "../../../shared/field-rules";
import {
  MAX_STOCK_GRAMS, MAX_STOCK_NOTE_LENGTH, type AdjustmentKind, type MaterialStock,
} from "../../../shared/inventory";
import { useConfirmAction } from "../../components/action-confirmation";
import { TextField } from "../../components/form-field";
import { QuantityField } from "../../components/quantity-field";
import { formatNumber } from "../../lib/format";
import { useJsonAction } from "../../lib/use-json-action";
import { assessAdjustment, newAdjustment } from "./adjustment-draft";

type AdjustmentDraft = ReturnType<typeof newAdjustment>;

function AdjustmentFields({ draft, change, stockGrams, afterGrams, sending }: {
  draft: AdjustmentDraft; change: (draft: AdjustmentDraft) => void; stockGrams: number;
  afterGrams: number | null; sending: boolean;
}) {
  const isCorrection = draft.kind === "correction";
  return <>
    <QuantityField label={isCorrection ? "Jumlah stok fisik (gram)" : "Jumlah bahan masuk (gram)"} unit="g"
      min={isCorrection ? 0 : 1} max={isCorrection ? MAX_STOCK_GRAMS : MAX_STOCK_GRAMS - stockGrams} readOnly={sending}
      rule={(quantity) => isCorrection && quantity !== "" && Number(quantity) === stockGrams
        ? "Jumlah ini sama dengan stok tercatat, jadi tidak perlu dikoreksi." : ""}
      value={draft.quantity} onChange={(event) => change({ ...draft, quantity: event.target.value })} />
    <TextField label={isCorrection ? "Alasan koreksi" : "Catatan (opsional)"} required={isCorrection} readOnly={sending}
      placeholder={isCorrection ? undefined : "Misalnya dibeli di Pasar Pagi"} rule={stockNoteProblem(isCorrection)}
      maxLength={MAX_STOCK_NOTE_LENGTH} value={draft.note} onChange={(event) => change({ ...draft, note: event.target.value })} />
    <div className="notice" role="status">
      {afterGrams !== null ? <p><strong>Stok setelah disimpan {formatNumber(afterGrams)} g.</strong></p>
        : <p>{isCorrection ? "Masukkan jumlah yang dihitung secara fisik. Isi 0 jika bahan habis."
          : "Jumlah yang diterima akan ditambahkan ke stok tercatat."}</p>}
    </div>
  </>;
}

export function StockAdjustmentForm({ material, onSaved, reload }: {
  material: MaterialStock; onSaved: (message: string) => void; reload: () => void;
}) {
  const confirm = useConfirmAction();
  const { send, sending, failed, clearFailure } = useJsonAction();
  const [draft, setDraft] = useState(() => newAdjustment("receipt"));
  const isCorrection = draft.kind === "correction";
  const { afterGrams, adjustment } = assessAdjustment(material, draft);
  const saveLabel = isCorrection ? "Simpan koreksi" : "Simpan bahan masuk";

  function chooseAdjustment(kind: AdjustmentKind) {
    setDraft(newAdjustment(kind));
    clearFailure();
  }

  async function submitAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!adjustment || sending) return;
    if (adjustment.kind === "correction" && !await confirm({
      title: `Simpan koreksi stok ${material.name}?`,
      description: `Stok tercatat berubah dari ${formatNumber(material.stockGrams)} g menjadi ${formatNumber(adjustment.grams)} g.`,
      confirmLabel: "Simpan koreksi",
    })) return;
    if (!await send("/api/inventory/adjustments", adjustment)) return;
    setDraft(newAdjustment(draft.kind));
    onSaved(`${isCorrection ? "Koreksi stok" : "Bahan masuk"} untuk ${material.name} tersimpan.`);
  }

  return (
    <section className="panel stock-editor" aria-labelledby="stock-edit-title">
      <h2 id="stock-edit-title">Ubah stok {material.name}</h2>
      <p className="muted">Stok tercatat {formatNumber(material.stockGrams)} g</p>
      <form className="operation-editor" onSubmit={submitAdjustment} aria-busy={sending}>
        <fieldset className="stock-editor__actions" disabled={sending}>
          <legend className="sr-only">Jenis perubahan stok</legend>
          <label><input type="radio" name="stock-action" checked={!isCorrection} onChange={() => chooseAdjustment("receipt")} />Catat bahan masuk</label>
          <label><input type="radio" name="stock-action" checked={isCorrection} onChange={() => chooseAdjustment("correction")} />Koreksi stok</label>
        </fieldset>
        <AdjustmentFields key={draft.kind} draft={draft} change={setDraft} stockGrams={material.stockGrams} afterGrams={afterGrams} sending={sending} />
        {failed && (
          <button className="text-action" type="button" onClick={() => { clearFailure(); reload(); }}>Muat ulang stok</button>
        )}
        <button className="button button--primary" type="submit" disabled={sending}>
          {sending ? "Menyimpan…" : saveLabel}
        </button>
      </form>
    </section>
  );
}
