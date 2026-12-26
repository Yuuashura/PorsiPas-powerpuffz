import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { ProcessedBatch, ProcessedStock, ProcessedStockData } from "../../../shared/processed-stock";
import { MAX_RECORDED_UNIT_COUNT } from "../../../shared/shifts";
import { useConfirmAction } from "../../components/action-confirmation";
import { PageHeading } from "../../components/page-heading";
import { PageState } from "../../components/page-state";
import { QuantityField } from "../../components/quantity-field";
import { useApiData } from "../../lib/api";
import { formatDate, formatNumber } from "../../lib/format";
import { useJsonAction } from "../../lib/use-json-action";

function BatchCard({ batch, onSaved }: { batch: ProcessedBatch; onSaved: (message: string) => void }) {
  const confirm = useConfirmAction();
  const { send, sending, error } = useJsonAction();
  return (
    <section className="panel operation-editor">
      <h3>{batch.productName}</h3>
      <p className="muted">{formatDate(batch.businessDate)}</p>
      <ul className="stock-history">{batch.inputs.map(({ name, units }, index) =>
        <li key={`${name}-${index}`}><span>{name}</span><strong>{formatNumber(units)} roti</strong></li>)}</ul>
      {batch.outputUnits === null ? (
        <form className="operation-editor" onSubmit={async (event) => {
          event.preventDefault();
          const outputUnits = Number(new FormData(event.currentTarget).get("output"));
          if (!await confirm({
            title: `Konfirmasi hasil ${batch.productName}?`,
            description: `${formatNumber(outputUnits)} ${batch.unit} akan dicatat sebagai hasil olahan dan masuk stok.`,
            confirmLabel: "Konfirmasi hasil",
          })) return;
          if (await send(`/api/drying/${encodeURIComponent(batch.id)}/confirm`, { outputUnits })) {
            onSaved(`Hasil ${batch.productName} tersimpan.`);
          }
        }}>
          <QuantityField label={`Jumlah hasil (${batch.unit})`} name="output" max={MAX_RECORDED_UNIT_COUNT} />
          {error && <p className="notice notice--error" role="alert">{error}</p>}
          <button className="button button--primary" type="submit" disabled={sending}>Konfirmasi hasil</button>
        </form>
      ) : <p className="notice notice--success">Hasil dikonfirmasi · {formatNumber(batch.outputUnits)} {batch.unit}</p>}
    </section>
  );
}

function ProcessedExitForm({ product, onSaved }: { product: ProcessedStock; onSaved: (message: string) => void }) {
  const [id, setId] = useState(() => crypto.randomUUID());
  const { send, sending, error } = useJsonAction();
  return (
    <form className="operation-editor" onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const fields = new FormData(form);
      if (await send("/api/drying/exits", {
        id, productCode: product.code, units: Number(fields.get("units")), kind: fields.get("kind"),
      })) {
        form.reset();
        setId(crypto.randomUUID());
        onSaved(`Stok keluar ${product.name} tersimpan.`);
      }
    }}>
      <label className="stacked-field">Jenis stok keluar
        <select name="kind"><option value="sale">Penjualan</option><option value="other">Pengeluaran lain</option></select>
      </label>
      <QuantityField label={`Jumlah keluar (${product.unit})`} name="units" min={1}
        max={Math.min(product.availableUnits, MAX_RECORDED_UNIT_COUNT)} />
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <button className="button button--primary" type="submit" disabled={sending}>Catat stok keluar</button>
    </form>
  );
}

export function ProcessedStockPage({ onSaved }: { onSaved: () => void }) {
  const { data, error, reload } = useApiData<ProcessedStockData>("/api/drying");
  const [search] = useSearchParams();
  const [message, setMessage] = useState("");
  const date = search.get("tanggal");
  const batchId = search.get("batch");
  const batches = data?.batches.filter((batch) => (!date || date === batch.businessDate) && (!batchId || batchId === batch.id));

  function saved(status: string) {
    setMessage(status);
    reload();
    onSaved();
  }

  return (
    <>
      <PageHeading title="Olahan sisa roti" description="Konfirmasi hasil olahan dan catat stok keluar dalam satuan setiap produk." />
      {error || !data ? <PageState error={error} retry={reload} /> : (
        <div className="operation-flow">
          {message && <p className="notice notice--success" role="status">{message}</p>}
          <div className="two-column-layout">
            <section className="operation-editor" aria-labelledby="processed-batches">
              <h2 id="processed-batches">Antrean dan hasil olahan</h2>
              {(date || batchId) && <Link to="/roti-kering">Tampilkan semua olahan</Link>}
              {batches?.length ? batches.map((batch) => <BatchCard key={batch.id} batch={batch} onSaved={saved} />)
                : <p className="state-panel">Belum ada olahan untuk ditampilkan.</p>}
            </section>
            <section className="operation-editor" aria-labelledby="processed-stock">
              <h2 id="processed-stock">Stok olahan</h2>
              {data.products.map((product) => (
                <div className="panel operation-editor" key={product.code}>
                  <h3>{product.name}</h3>
                  <p>{formatNumber(product.availableUnits)} {product.unit} tersedia</p>
                  {product.availableUnits > 0 && <ProcessedExitForm product={product} onSaved={saved} />}
                </div>
              ))}
              {!data.products.length && <Link className="button button--outline" to="/produk/tambah">Daftarkan produk olahan</Link>}
            </section>
          </div>
          <div className="closing-footer">
            <Link className="button button--outline" to="/tutup-hari">Kembali ke tutup hari</Link>
            <Link className="button button--primary" to="/laporan">Buka laporan</Link>
          </div>
        </div>
      )}
    </>
  );
}
