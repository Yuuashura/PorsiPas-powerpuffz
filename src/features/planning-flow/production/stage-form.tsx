import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { isOperationCount, MAX_OPERATION_UNITS } from "../../../../shared/operations";
import { estimateStageCost, type ProductionProduct } from "../../../../shared/production";
import { formatMoney, formatNumber } from "../../../lib/format";
import { notifyMaterialStockChange } from "../../../lib/material-stock-change";
import { useOperationWrite } from "../operations/use-operation-day";

export function StageForm({ product, date, remainingTrays, onSaved }: {
  product: ProductionProduct;
  date: string;
  remainingTrays: number;
  onSaved: (message: string) => void;
}) {
  const { save, sending, error } = useOperationWrite(date);
  const [id, setId] = useState(() => crypto.randomUUID());
  const [trays, setTrays] = useState("1");
  const [units, setUnits] = useState("");
  const [editedGrams, setEditedGrams] = useState<Record<string, string>>({});
  const trayCount = Number(trays);
  const capacity = trayCount * product.unitsPerTray;
  const fields = product.materials.map((material) => ({
    ...material, value: editedGrams[material.code] ?? String(trayCount * material.gramsPerTray),
  }));
  const usage = Object.fromEntries(fields.map(({ code, value }) => [code, Number(value)]));
  const stageCostIdr = estimateStageCost(product.materials, usage);
  const missing = fields.filter(({ value, stockGrams }) => Number(value) > stockGrams);
  const materialValid = fields.every(({ value }) => value !== "" && isOperationCount(Number(value)))
    && Object.values(usage).some((grams) => grams > 0);
  const eligible = isOperationCount(trayCount) && trayCount >= 1 && trayCount <= remainingTrays
    && units !== "" && isOperationCount(Number(units)) && Number(units) <= capacity
    && materialValid && !missing.length && stageCostIdr !== null;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!eligible || sending) return;
    const recordedUnits = Number(units);
    if (await save("production-stage", { id, productCode: product.code, trays: trayCount, units: recordedUnits, usage })) {
      notifyMaterialStockChange();
      setId(crypto.randomUUID());
      setTrays("1");
      setUnits("");
      setEditedGrams({});
      onSaved(`Tahap tersimpan. ${formatNumber(recordedUnits)} ${product.name} ditambahkan ke stok siap jual.`);
    }
  }

  return (
    <form className="operation-editor" onSubmit={submit} aria-busy={sending}>
      <fieldset disabled={sending}>
        <div className="stage-counts">
          <label>Loyang tahap ini
            <input type="number" min={1} max={remainingTrays} step={1} inputMode="numeric" required
              value={trays} onChange={(event) => setTrays(event.target.value)} />
          </label>
          <label>Tambahan roti jadi
            <input type="number" min={0} max={Math.min(capacity, MAX_OPERATION_UNITS)} step={1} inputMode="numeric" required
              placeholder={String(capacity)} value={units} onChange={(event) => setUnits(event.target.value)} />
          </label>
        </div>
        <h3>Pemakaian bahan aktual</h3>
        {fields.length ? (
          <div className="stage-materials">
            {fields.map(({ code, name, stockGrams, value }) => (
              <div key={code} className="stage-material">
                <label htmlFor={`usage-${code}`}>{name}</label>
                <small id={`stock-${code}`}>{formatNumber(stockGrams)} g tersedia</small>
                <input id={`usage-${code}`} type="number" inputMode="numeric" min={0}
                  max={Math.min(stockGrams, MAX_OPERATION_UNITS)} step={1} required aria-describedby={`stock-${code}`}
                  value={value} onChange={(event) => setEditedGrams({ ...editedGrams, [code]: event.target.value })} />
              </div>
            ))}
          </div>
        ) : <p className="notice">Produk ini belum memiliki resep bahan.</p>}
      </fieldset>
      {missing.length > 0 ? (
        <div className="notice notice--error" role="status">
          {missing.map(({ code, name, stockGrams }) => <p key={code}>{name} kurang {formatNumber(usage[code] - stockGrams)} g.</p>)}
        </div>
      ) : materialValid && (
        <div className="notice">
          {stageCostIdr === null
            ? <p>Lengkapi harga bahan di <Link to="/persediaan">persediaan</Link>.</p>
            : <h3>Biaya bahan {formatMoney(stageCostIdr)}</h3>}
          {eligible && <p>Stok siap jual menjadi {formatNumber(product.availableUnits + Number(units))} roti setelah konfirmasi.</p>}
        </div>
      )}
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <button className="button button--primary" type="submit" disabled={!eligible || sending}>
        {sending ? "Menyimpan…" : eligible ? `Konfirmasi ${formatNumber(Number(units))} roti` : "Konfirmasi tahap"}
      </button>
    </form>
  );
}
