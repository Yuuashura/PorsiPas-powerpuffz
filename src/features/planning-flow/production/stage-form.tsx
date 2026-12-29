import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { MAX_OPERATION_UNITS } from "../../../../shared/operations";
import type { ProductionProduct } from "../../../../shared/production";
import { QuantityField } from "../../../components/quantity-field";
import { formatMoney, formatNumber } from "../../../lib/format";
import { notifyMaterialStockChange } from "../../../lib/material-stock-change";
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

export function StageForm({ product, date, remainingTrays, onSaved }: {
  product: ProductionProduct;
  date: string;
  remainingTrays: number;
  onSaved: (message: string) => void;
}) {
  const { save, sending } = useOperationWrite(date);
  const [draft, setDraft] = useState(newStage);
  const assessment = assessStage(product, remainingTrays, draft);
  const { payload, capacity, fields, usesNothing, missingSetup } = assessment;
  const confirmLabel = payload ? `Konfirmasi ${formatNumber(payload.units)} roti` : "Konfirmasi tahap";

  function editUsage(code: string, grams: string) {
    setDraft({ ...draft, editedGrams: { ...draft.editedGrams, [code]: grams } });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!payload || sending) return;
    if (!await save("production-stage", payload)) return;
    notifyMaterialStockChange();
    setDraft(newStage());
    onSaved(`Tahap tersimpan. ${formatNumber(payload.units)} ${product.name} ditambahkan ke stok siap jual.`);
  }

  return (
    <form className="operation-editor" onSubmit={submit} aria-busy={sending}>
      <fieldset>
        <div className="stage-counts">
          <QuantityField label="Loyang tahap ini" min={1} max={remainingTrays} readOnly={sending}
            value={draft.trays} onChange={(event) => setDraft({ ...draft, trays: event.target.value })} />
          <QuantityField label="Tambahan roti jadi" readOnly={sending} max={Math.min(capacity || MAX_OPERATION_UNITS, MAX_OPERATION_UNITS)}
            hint={capacity ? `Maksimal ${formatNumber(capacity)} roti untuk ${formatNumber(Number(draft.trays))} loyang` : undefined} value={draft.units}
            onChange={(event) => setDraft({ ...draft, units: event.target.value })} />
        </div>
        <h3>Pemakaian bahan aktual</h3>
        {fields.length ? (
          <div className="stage-materials">
            {fields.map(({ code, name, stockGrams, value }, index) => (
              <QuantityField key={code} label={name} hint={`${formatNumber(stockGrams)} g tersedia`} unit="g"
                max={Math.min(stockGrams, MAX_OPERATION_UNITS)} value={value} readOnly={sending}
                rule={() => index === 0 && usesNothing ? "Isi gram untuk minimal satu bahan." : ""}
                onChange={(event) => editUsage(code, event.target.value)} />
            ))}
          </div>
        ) : <p className="notice">Produk ini belum memiliki resep bahan. <Link to={`/produk/${product.code}`}>Isi resep</Link></p>}
      </fieldset>
      <StageSummary assessment={assessment} availableUnits={product.availableUnits} />
      <button className="button button--primary" type="submit" disabled={missingSetup || sending}>
        {sending ? "Menyimpan…" : confirmLabel}
      </button>
    </form>
  );
}
