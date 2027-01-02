import { useState, type SubmitEvent } from "react";
import { Link } from "react-router-dom";
import { MAX_RECORDED_UNIT_COUNT } from "../../../../shared/counts";
import type { ProductionProduct } from "../../../../shared/production";
import { useConfirmAction } from "../../../components/action-confirmation";
import { QuantityField } from "../../../components/quantity-field";
import { SubmitButton } from "../../../components/submit-button";
import { formatMoney, formatNumber } from "../../../lib/format";
import { notifyStockChange } from "../../../lib/stock-refresh";
import { useOperationWrite } from "../operations/use-operation-day";
import { assessStage, newStage } from "./stage-draft";

function StageSummary({ assessment, availableUnits }: {
  assessment: ReturnType<typeof assessStage>; availableUnits: number;
}) {
  const { shortages, complete, costIdr, payload } = assessment;
  if (shortages.length) return (
    <div className="notice notice--error" role="status">
      {shortages.map(({ code, name, missingGrams }) => <p key={code}>{name} kurang {formatNumber(missingGrams)} g.</p>)}
    </div>
  );
  if (!complete) return null;
  return (
    <div className="notice">
      {costIdr === null
        ? <p>Lengkapi harga bahan di <Link to="/persediaan">persediaan</Link>.</p>
        : <h3>Biaya bahan {formatMoney(costIdr)}</h3>}
      {payload && <p>Stok siap jual menjadi {formatNumber(availableUnits + payload.units)} roti setelah konfirmasi.</p>}
    </div>
  );
}

function StageMaterials({ product, assessment: { fields, usesNothing }, sending, change }: {
  product: ProductionProduct; assessment: ReturnType<typeof assessStage>; sending: boolean; change: (code: string, grams: string) => void;
}) {
  if (!fields.length) return <p className="notice">Produk ini belum memiliki resep bahan. <Link to={`/produk/${product.code}`}>Isi resep</Link></p>;
  return (
    <div className="stage-materials">
      <p className="muted">Terisi dari resep. Ubah sesuai bahan yang benar-benar terpakai.</p>
      {fields.map(({ code, name, stockGrams, value }, index) => (
        <QuantityField key={code} label={name} hint={`${formatNumber(stockGrams)} g tersedia`} unit="g"
          max={Math.min(stockGrams, MAX_RECORDED_UNIT_COUNT)} value={value} readOnly={sending}
          rule={() => index === 0 && usesNothing ? "Isi gram untuk minimal satu bahan." : ""}
          onChange={(event) => change(code, event.target.value)} />
      ))}
    </div>
  );
}

export type StageOutcome = {
  /** `finished` means that no tray of this bread is left. */
  onSaved: (message: string, finished: boolean) => void;
  /** The day changed elsewhere, so the page has to read it again. */
  onRefused: () => void;
};

export function StageForm({ product, date, remainingTrays, onSaved, onRefused }: StageOutcome & {
  product: ProductionProduct;
  date: string;
  remainingTrays: number;
}) {
  const { save, sending } = useOperationWrite(date);
  const confirm = useConfirmAction();
  const [draft, setDraft] = useState(newStage);
  const assessment = assessStage(product, remainingTrays, draft);
  const { payload, capacity, missingSetup } = assessment;
  const confirmLabel = payload ? `Konfirmasi ${formatNumber(payload.units)} roti` : "Konfirmasi tahap";

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!payload || sending) return;
    const units = formatNumber(payload.units);
    if (!await confirm({
      title: `Catat ${units} ${product.name} dari ${formatNumber(payload.trays)} loyang?`,
      description: "Stok roti dan bahan langsung berubah. Tahap yang sudah dicatat tidak bisa diubah atau dihapus.",
      confirmLabel: "Catat tahap",
    })) return;
    if (!await save("production-stage", payload)) return onRefused();
    notifyStockChange();
    setDraft(newStage());
    onSaved(`Tahap tersimpan. ${units} ${product.name} ditambahkan ke stok siap jual.`, payload.trays === remainingTrays);
  }

  return (
    <form className="form-stack" onSubmit={submit} aria-busy={sending}>
      <fieldset>
        <legend className="sr-only">Hasil dan pemakaian tahap ini</legend>
        <div className="field-grid">
          <QuantityField label="Loyang tahap ini" min={1} max={remainingTrays} readOnly={sending}
            value={draft.trays} onChange={(event) => setDraft({ ...draft, trays: event.target.value })} />
          <QuantityField label="Tambahan roti jadi" readOnly={sending} max={Math.min(capacity || MAX_RECORDED_UNIT_COUNT, MAX_RECORDED_UNIT_COUNT)}
            hint={capacity ? `Maksimal ${formatNumber(capacity)} roti untuk ${formatNumber(Number(draft.trays))} loyang` : undefined} value={draft.units}
            onChange={(event) => setDraft({ ...draft, units: event.target.value })} />
        </div>
        <h3>Pemakaian bahan aktual</h3>
        <StageMaterials product={product} assessment={assessment} sending={sending}
          change={(code, grams) => setDraft({ ...draft, editedGrams: { ...draft.editedGrams, [code]: grams } })} />
      </fieldset>
      <StageSummary assessment={assessment} availableUnits={product.availableUnits} />
      <SubmitButton sending={sending} disabled={missingSetup}>{confirmLabel}</SubmitButton>
    </form>
  );
}
