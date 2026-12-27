import { Link } from "react-router-dom";
import { MAX_RECORDED_UNIT_COUNT, type DryingBatch } from "../../../shared/shifts";
import { useConfirmAction } from "../../components/action-confirmation";
import { useToast } from "../../components/action-toast";
import { PageHeading } from "../../components/page-heading";
import { PageState } from "../../components/page-state";
import { QuantityField } from "../../components/quantity-field";
import { useApiData } from "../../lib/api";
import { formatDate, formatDryingResult, formatNumber } from "../../lib/format";
import { useJsonAction } from "../../lib/use-json-action";

function DryingForm({ batchId, onSaved }: { batchId: string; onSaved: () => void }) {
  const confirm = useConfirmAction();
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  return (
    <form className="operation-editor" onSubmit={async (event) => {
      event.preventDefault();
      const formFields = new FormData(event.currentTarget);
      const outputPackages = Number(formFields.get("packages"));
      if (!await confirm({
        title: "Simpan hasil roti kering?",
        description: `Laporan akan mencatat hasil sebanyak ${formatNumber(outputPackages)} bungkus.`,
        confirmLabel: "Simpan hasil",
      })) return;
      if (await send(`/api/drying/${batchId}/confirm`, { outputPackages })) {
        showToast("success", `Hasil roti kering tersimpan, ${formatNumber(outputPackages)} bungkus.`);
        onSaved();
      }
    }}>
      <QuantityField label="Hasil roti kering (bungkus)" name="packages" max={MAX_RECORDED_UNIT_COUNT} />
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
        {batch.inputs.map(({ productCode, name, units: inputUnits }) => <li key={productCode}>
          <strong>{name}</strong><span>{formatNumber(inputUnits)} buah</span>
        </li>)}
      </ul>
      <p className={isPending ? "notice" : "notice notice--success"} role="status">{formatDryingResult(batch)}</p>
      {isPending && <DryingForm batchId={batch.id} onSaved={onSaved} />}
    </article>
  );
}

export function DryingPage({ onSaved }: { onSaved: () => void }) {
  const { data: batches, error, reload } = useApiData<DryingBatch[]>("/api/drying");
  return (
    <>
      <PageHeading title="Roti kering" description="Catat jumlah bungkus dari setiap pengolahan sisa roti." />
      {error || !batches ? <PageState error={error} retry={reload} /> : batches.length
        ? <div className="operation-flow">
          {batches.map((batch) => <BatchCard key={batch.id} batch={batch} onSaved={() => { reload(); onSaved(); }} />)}
        </div> : <p className="state-panel">Belum ada antrean. Pilih sisa roti saat <Link to="/ganti-shift">ganti shift</Link> atau <Link to="/tutup-hari">tutup hari</Link>.</p>}
    </>
  );
}
