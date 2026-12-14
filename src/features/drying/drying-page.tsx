import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { MAX_DRY_PIECES, type DryingBatch, type DryingData } from "../../../shared/contracts";
import { PageState } from "../../components/page-state";
import { ProductIdentity } from "../../components/product-identity";
import { ProductPhoto } from "../../components/product-photo";
import { apiRequest, useApiData } from "../../lib/api";
import { formatDate, formatMoney, formatNumber } from "../../lib/format";

type Confirmation = { outputPieces: number; dryStockPieces: number };

function DryingSources({ batch }: { batch: DryingBatch }) {
  const total = batch.sources.reduce((sum, product) => sum + product.inputUnits, 0);

  return (
    <section className="panel drying-sources" aria-labelledby="drying-sources-title">
      <h2 id="drying-sources-title">Roti sisa yang diolah</h2>
      <p className="muted">Dipilah sebagai layak diolah saat tutup hari.</p>
      <table className="sources-table">
        <thead><tr><th scope="col">Asal produk</th><th scope="col">Jumlah diolah</th></tr></thead>
        <tbody>
          {batch.sources.map((product) => (
            <tr key={product.code}>
              <th scope="row">
                <ProductIdentity product={product} />
                {Boolean(product.origins?.length) && <ul className="dry-origin-list">
                  {product.origins?.map((origin, index) => <li key={`${origin.originDate}-${index}`}>
                    {formatNumber(origin.units)} roti asal {formatDate(origin.originDate)}
                  </li>)}
                </ul>}
              </th>
              <td>{formatNumber(product.inputUnits)} roti</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr><th scope="row">Total roti asal</th><td>{formatNumber(total)} roti</td></tr></tfoot>
      </table>
      <div className="notice source-note">
        <h3>Roti asal sudah disisihkan</h3>
        <p>Catatan olahan memakai sumber roti yang dipilih pada penutupan {formatDate(batch.businessDate)}.</p>
      </div>
    </section>
  );
}

function WasteSummary({ batch }: { batch: DryingBatch }) {
  const cost = batch.wasteCostIdr === null
    ? "Estimasi biaya bahan belum lengkap."
    : `Estimasi biaya bahan ${formatMoney(batch.wasteCostIdr)}.`;

  return (
    <aside className="notice waste-note">
      <h2>Limbah dari penutupan hari</h2>
      <p>{formatNumber(batch.discardedUnits)} roti dicatat sebagai dibuang. {cost}</p>
    </aside>
  );
}

function DryingResult({
  batch, dryStockPieces, onSaved, reload,
}: {
  batch: DryingBatch;
  dryStockPieces: number;
  onSaved: () => void;
  reload: () => void;
}) {
  const [quantity, setQuantity] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<Confirmation>();
  const confirmation = useRef<HTMLDivElement>(null);
  const recorded = saved?.outputPieces ?? batch.outputPieces;
  const stock = saved?.dryStockPieces ?? dryStockPieces;
  const candidate = quantity === "" ? undefined : Number(quantity);
  const valid = candidate !== undefined && Number.isInteger(candidate)
    && candidate >= 0 && candidate <= MAX_DRY_PIECES;

  useEffect(() => {
    if (saved) confirmation.current?.focus();
  }, [saved]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || sending) return;
    setSending(true);
    setError("");
    try {
      const result = await apiRequest<Confirmation>(`/api/drying/${encodeURIComponent(batch.id)}/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ outputPieces: candidate }),
      });
      setSaved(result);
      onSaved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Hasil belum bisa disimpan.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="panel drying-result" aria-labelledby="drying-product-title">
      <ProductPhoto product={batch.outputProduct} />
      <h2 id="drying-product-title">{batch.outputProduct.name}</h2>
      <p className="muted">Olahan · Satuan keping</p>

      {recorded !== null ? (
        <div className="notice notice--success save-summary" tabIndex={-1} ref={confirmation} role="status">
          <h3>Hasil olahan tersimpan</h3>
          <p>{formatNumber(recorded)} keping dihasilkan. Total stok roti kering {formatNumber(stock)} keping.</p>
        </div>
      ) : (
        <form className="drying-form" onSubmit={submit} aria-busy={sending}>
          <label htmlFor="pieces">Total roti kering yang dihasilkan</label>
          <div className="quantity-input">
            <input
              id="pieces" name="pieces" type="number" inputMode="numeric"
              min="0" max={MAX_DRY_PIECES} step="1" placeholder="Contoh: 16" required
              value={quantity} disabled={sending}
              onChange={(event) => setQuantity(event.target.value)}
              aria-describedby="pieces-hint"
            />
            <span aria-hidden="true">keping</span>
          </div>
          <p id="pieces-hint" className="muted">Masukkan hasil aktual dalam keping. Isi 0 jika tidak ada hasil olahan.</p>
          <div className="notice save-summary" aria-live="polite">
            <h3>{valid ? `Stok roti kering +${formatNumber(candidate)} keping` : "Stok roti kering"}</h3>
            <p>{valid ? `Total setelah konfirmasi ${formatNumber(stock + candidate)} keping.` : `Saat ini ${formatNumber(stock)} keping.`}</p>
          </div>
          {error && (
            <div className="notice notice--error" role="alert">
              <p>{error}</p>
              <button className="text-action" type="button" onClick={() => { setError(""); reload(); }}>Muat ulang data</button>
            </div>
          )}
          <button className="button button--primary" type="submit" disabled={!valid || sending || !batch.sources.length}>
            {sending ? "Menyimpan…" : valid ? `Konfirmasi ${formatNumber(candidate)} keping` : "Konfirmasi hasil olahan"}
          </button>
        </form>
      )}
    </section>
  );
}

export function DryingPage({ onSaved }: { onSaved: () => void }) {
  const [search] = useSearchParams();
  const batchId = search.get("batch");
  return <DryingBatchPage key={batchId} batchId={batchId} onSaved={onSaved} />;
}

function DryingBatchPage({ batchId, onSaved }: { batchId: string | null; onSaved: () => void }) {
  const { data, error, reload } = useApiData<DryingData>(batchId ? `/api/drying?batch=${encodeURIComponent(batchId)}` : "/api/drying");
  const pending = data?.pendingBatches.filter((batch) => batch.id !== data.batch?.id) ?? [];

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Pengolahan roti kering</h1>
          <p>Catat roti sisa yang dipakai dan hasil setelah diolah.</p>
        </div>
        <Link className="button button--outline" to="/tutup-hari">Buka tutup hari</Link>
      </header>

      {!error && pending.length > 0 && (
        <section className="notice pending-drying" aria-labelledby="pending-drying-title">
          <h2 id="pending-drying-title">Batch lain menunggu hasil</h2>
          <ul>
            {pending.map((batch) => <li key={batch.id}>
              <Link to={`/roti-kering?batch=${encodeURIComponent(batch.id)}`}>{formatDate(batch.businessDate)}</Link>
            </li>)}
          </ul>
        </section>
      )}
      {error || !data ? <PageState error={error} retry={reload} /> : data.batch ? (
        <>
          <div className="drying-layout">
            <DryingSources batch={data.batch} />
            <DryingResult key={data.batch.id} batch={data.batch} dryStockPieces={data.dryStockPieces}
              onSaved={() => { reload(); onSaved(); }} reload={reload} />
          </div>
          <WasteSummary batch={data.batch} />
        </>
      ) : (
        <div className="state-panel">
          <h2>Belum ada sisa yang siap diolah</h2>
          <p>Stok roti kering saat ini {formatNumber(data.dryStockPieces)} keping.</p>
        </div>
      )}
    </>
  );
}
