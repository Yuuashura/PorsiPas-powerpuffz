import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { MAX_OPERATION_UNITS } from "../../../../shared/operations";
import type { ProductionProduct } from "../../../../shared/production";
import { QuantityInput } from "../../../components/quantity-field";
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
  const { payload, capacity, fields } = assessment;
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
      <fieldset disabled={sending}>
        <div className="stage-counts">
          <label>Loyang tahap ini
            <QuantityInput min={1} max={remainingTrays} required
              value={draft.trays} onChange={(event) => setDraft({ ...draft, trays: event.target.value })} />
          </label>
          <label>Tambahan roti jadi
            <QuantityInput max={Math.min(capacity, MAX_OPERATION_UNITS)} required
              placeholder={String(capacity)} value={draft.units}
              onChange={(event) => setDraft({ ...draft, units: event.target.value })} />
          </label>
        </div>
        <h3>Pemakaian bahan aktual</h3>
        {fields.length ? (
          <div className="stage-materials">
            {fields.map(({ code, name, stockGrams, value }) => (
              <div key={code} className="stage-material">
                <label htmlFor={`usage-${code}`}>{name}</label>
                <small id={`stock-${code}`}>{formatNumber(stockGrams)} g tersedia</small>
                <QuantityInput id={`usage-${code}`} max={Math.min(stockGrams, MAX_OPERATION_UNITS)} required aria-describedby={`stock-${code}`}
                  value={value} onChange={(event) => editUsage(code, event.target.value)} />
              </div>
            ))}
          </div>
        ) : <p className="notice">Produk ini belum memiliki resep bahan.</p>}
      </fieldset>
      <StageSummary assessment={assessment} availableUnits={product.availableUnits} />
      <button className="button button--primary" type="submit" disabled={!payload || sending}>
        {sending ? "Menyimpan…" : confirmLabel}
      </button>
    </form>
  );
}
