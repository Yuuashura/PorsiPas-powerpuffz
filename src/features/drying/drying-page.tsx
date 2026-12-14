import { Link } from "react-router-dom";
import { MAX_BREAD_COUNT, type DryingBatch } from "../../../shared/shifts";
import { PageState } from "../../components/page-state";
import { useApiData } from "../../lib/api";
import { formatDate, formatDryingResult, formatNumber } from "../../lib/format";
import { useJsonAction } from "../../lib/use-json-action";

function DryingForm({ id, onSaved }: { id: string; onSaved: () => void }) {
  const { send, sending, error } = useJsonAction();
  return (
    <form className="operation-editor" onSubmit={async (event) => {
      event.preventDefault();
      const fields = new FormData(event.currentTarget);
      if (await send(`/api/drying/${id}/confirm`, { outputPackages: Number(fields.get("packages")) })) onSaved();
    }}>
      <label className="stacked-field">Hasil roti kering (bungkus)
        <input name="packages" type="number" inputMode="numeric" min={0} max={MAX_BREAD_COUNT} step={1} required />
      </label>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <button className="button button--primary" type="submit" disabled={sending}>
        {sending ? "Menyimpan…" : "Simpan hasil bungkus"}
      </button>
    </form>
  );
}

function BatchCard({ batch, onSaved }: { batch: DryingBatch; onSaved: () => void }) {
  const isPending = batch.sourceShift !== null && batch.outputPackages === null;
  return (
    <article className="panel operation-editor">
      <h2>{formatDate(batch.businessDate)}{batch.sourceShift === null ? "" : ` · Shift ${batch.sourceShift}`}</h2>
      <ul className="stock-history">
        {batch.inputs.map((item) => <li key={item.productCode}>
          <strong>{item.name}</strong><span>{formatNumber(item.units)} buah</span>
        </li>)}
      </ul>
      <p className={isPending ? "notice" : "notice notice--success"} role="status">{formatDryingResult(batch)}</p>
      {isPending && <DryingForm id={batch.id} onSaved={onSaved} />}
    </article>
  );
}

export function DryingPage({ onSaved }: { onSaved: () => void }) {
  const { data, error, reload } = useApiData<DryingBatch[]>("/api/drying");
  return (
    <>
      <header className="page-heading"><div><h1>Roti kering</h1><p>Catat jumlah bungkus dari setiap pengolahan sisa roti.</p></div></header>
      {error || !data ? <PageState error={error} retry={reload} /> : data.length
        ? <div className="operation-flow">
          {data.map((batch) => <BatchCard key={batch.id} batch={batch} onSaved={() => { reload(); onSaved(); }} />)}
        </div> : <p className="state-panel">Belum ada antrean. Pilih sisa roti saat <Link to="/ganti-shift">ganti shift</Link> atau <Link to="/tutup-hari">tutup hari</Link>.</p>}
    </>
  );
}
