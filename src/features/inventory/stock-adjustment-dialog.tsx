import { useState, type SubmitEvent } from "react";
import { stockNoteProblem } from "../../../shared/field-rules";
import {
  MAX_COST_IDR, MAX_STOCK_GRAMS, MAX_STOCK_NOTE_LENGTH, type AdjustmentKind, type MaterialStock,
} from "../../../shared/inventory";
import { useConfirmAction } from "../../components/action-confirmation";
import { FormDialog } from "../../components/form-dialog";
import { TextField } from "../../components/form-field";
import { QuantityField } from "../../components/quantity-field";
import { SubmitButton } from "../../components/submit-button";
import { formatMoney, formatNumber } from "../../lib/format";
import { useJsonAction } from "../../components/use-json-action";
import { assessAdjustment, newAdjustment, type AdjustmentDraft } from "./adjustment-draft";

function KindChoice({ kind, choose, disabled }: { kind: AdjustmentKind; choose: (kind: AdjustmentKind) => void; disabled: boolean }) {
  return (
    <fieldset className="stock-editor__actions" disabled={disabled}>
      <legend className="sr-only">Jenis perubahan stok</legend>
      <label><input type="radio" name="stock-action" checked={kind === "receipt"} onChange={() => choose("receipt")} />Catat bahan masuk</label>
      <label><input type="radio" name="stock-action" checked={kind === "correction"} onChange={() => choose("correction")} />Koreksi stok</label>
    </fieldset>
  );
}

function PriceField({ draft, change, currentPrice, sending }: {
  draft: AdjustmentDraft; change: (draft: AdjustmentDraft) => void; currentPrice: number | null; sending: boolean;
}) {
  const changed = currentPrice !== null && draft.price !== "" && Number(draft.price) !== currentPrice;
  return (
    <QuantityField label="Harga beli per kg (Rp)" max={MAX_COST_IDR} readOnly={sending} value={draft.price ?? ""}
      hint={changed ? `Harga bahan berubah dari ${formatMoney(currentPrice)} menjadi harga ini.` : "Ubah jika toko ini menjual dengan harga lain."}
      onChange={(event) => change({ ...draft, price: event.target.value })} />
  );
}

function AdjustmentSummary({ draft, assessed: { afterGrams, totalIdr } }: { draft: AdjustmentDraft; assessed: ReturnType<typeof assessAdjustment> }) {
  if (afterGrams === null) {
    return <p>{draft.kind === "correction" ? "Masukkan jumlah yang dihitung secara fisik. Isi 0 jika bahan habis."
      : "Jumlah yang diterima akan ditambahkan ke stok tercatat."}</p>;
  }
  return <>
    {totalIdr !== null && <p>Masuk {formatNumber(Number(draft.quantity) / 1000)} kg, total {formatMoney(totalIdr)}.</p>}
    <p><strong>Stok setelah disimpan {formatNumber(afterGrams)} g.</strong></p>
  </>;
}

function AdjustmentFields({ draft, change, material, assessed, sending }: {
  draft: AdjustmentDraft; change: (draft: AdjustmentDraft) => void; material: MaterialStock;
  assessed: ReturnType<typeof assessAdjustment>; sending: boolean;
}) {
  const isCorrection = draft.kind === "correction";
  const { stockGrams, costPerKgIdr = null } = material;
  return <>
    <QuantityField label={isCorrection ? "Jumlah stok fisik (gram)" : "Jumlah bahan masuk (gram)"} unit="g"
      min={isCorrection ? 0 : 1} max={isCorrection ? MAX_STOCK_GRAMS : MAX_STOCK_GRAMS - stockGrams} readOnly={sending}
      rule={(quantity) => isCorrection && quantity !== "" && Number(quantity) === stockGrams
        ? "Jumlah ini sama dengan stok tercatat, jadi tidak perlu dikoreksi." : ""}
      value={draft.quantity} onChange={(event) => change({ ...draft, quantity: event.target.value })} />
    {draft.price !== null && <PriceField draft={draft} change={change} currentPrice={costPerKgIdr} sending={sending} />}
    <TextField label={isCorrection ? "Alasan koreksi" : "Catatan (opsional)"} required={isCorrection} readOnly={sending}
      placeholder={isCorrection ? undefined : "Misalnya dibeli di Pasar Pagi"} rule={stockNoteProblem(isCorrection)}
      maxLength={MAX_STOCK_NOTE_LENGTH} value={draft.note} onChange={(event) => change({ ...draft, note: event.target.value })} />
    <div className="notice" role="status"><AdjustmentSummary draft={draft} assessed={assessed} /></div>
  </>;
}

export function StockAdjustmentDialog({ material, planning, onSaved, reload, onClose }: {
  material: MaterialStock; planning: boolean; onSaved: (message: string) => void; reload: () => void; onClose: () => void;
}) {
  const confirm = useConfirmAction();
  const { send, sending, failed, clearFailure } = useJsonAction();
  const { name, stockGrams, costPerKgIdr } = material;
  const newDraft = (kind: AdjustmentKind) => newAdjustment(kind, planning && kind === "receipt" ? String(costPerKgIdr ?? "") : null);
  const [draft, setDraft] = useState(() => newDraft("receipt"));
  const isCorrection = draft.kind === "correction";
  const assessed = assessAdjustment(material, draft);
  const { adjustment } = assessed;
  const saveLabel = isCorrection ? "Simpan koreksi" : "Simpan bahan masuk";

  function chooseAdjustment(kind: AdjustmentKind) {
    setDraft(newDraft(kind));
    clearFailure();
  }

  async function submitAdjustment(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!adjustment || sending) return;
    if (adjustment.kind === "correction" && !await confirm({
      title: `Simpan koreksi stok ${name}?`,
      description: `Stok tercatat berubah dari ${formatNumber(stockGrams)} g menjadi ${formatNumber(adjustment.grams)} g.`,
      confirmLabel: "Simpan koreksi",
    })) return;
    if (!await send("/api/inventory/adjustments", adjustment)) return;
    onSaved(`${isCorrection ? "Koreksi stok" : "Bahan masuk"} untuk ${name} tersimpan.`);
  }

  return (
    <FormDialog title={`Ubah stok ${name}`} onClose={onClose}
      intro={`Stok sekarang ${formatNumber(stockGrams)} g${planning && costPerKgIdr != null ? `, harga sekarang ${formatMoney(costPerKgIdr)} per kg` : ""}.`}>
      <form className="operation-editor" onSubmit={submitAdjustment} aria-busy={sending}>
        <KindChoice kind={draft.kind} choose={chooseAdjustment} disabled={sending} />
        <AdjustmentFields key={draft.kind} draft={draft} change={setDraft} material={material} assessed={assessed} sending={sending} />
        {failed && (
          <button className="text-action" type="button" onClick={() => { clearFailure(); reload(); }}>Muat ulang stok</button>
        )}
        <div className="action-dialog__buttons">
          <button className="button button--outline" type="button" onClick={onClose}>Batal</button>
          <SubmitButton sending={sending}>{saveLabel}</SubmitButton>
        </div>
      </form>
    </FormDialog>
  );
}
