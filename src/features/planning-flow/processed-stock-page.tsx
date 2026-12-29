import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { ProcessedBatch, ProcessedStock } from "../../../shared/processed-stock";
import { MAX_RECORDED_UNIT_COUNT } from "../../../shared/shifts";
import { useConfirmAction } from "../../components/action-confirmation";
import { useToast } from "../../components/action-toast";
import { SelectField } from "../../components/form-field";
import { PageHeading } from "../../components/page-heading";
import { PagedList } from "../../components/paged-list";
import { PageState } from "../../components/page-state";
import { QuantityField } from "../../components/quantity-field";
import { useApiData } from "../../lib/api";
import { formatDate, formatNumber } from "../../lib/format";
import { useJsonAction } from "../../lib/use-json-action";
import { usePages } from "../../lib/use-pages";

function BatchCard({ batch, onSaved }: { batch: ProcessedBatch; onSaved: (message: string) => void }) {
  const confirm = useConfirmAction();
  const { send, sending } = useJsonAction();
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
          <button className="button button--primary" type="submit" disabled={sending}>Konfirmasi hasil</button>
        </form>
      ) : <p className="notice notice--success">Hasil dikonfirmasi · {formatNumber(batch.outputUnits)} {batch.unit}</p>}
    </section>
  );
}

function ProcessedExitForm({ product, onSaved }: { product: ProcessedStock; onSaved: (message: string) => void }) {
  const [id, setId] = useState(() => crypto.randomUUID());
  const { send, sending } = useJsonAction();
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
      <SelectField label="Jenis stok keluar" name="kind" required>
        <option value="sale">Penjualan</option><option value="other">Pengeluaran lain</option>
      </SelectField>
      <QuantityField label={`Jumlah keluar (${product.unit})`} name="units" min={1}
        max={Math.min(product.availableUnits, MAX_RECORDED_UNIT_COUNT)} />
      <button className="button button--primary" type="submit" disabled={sending}>Catat stok keluar</button>
    </form>
  );
}

function StockList({ products, onSaved }: { products: ProcessedStock[]; onSaved: (message: string) => void }) {
  if (!products.length) return <Link className="button button--outline" to="/produk/tambah">Daftarkan produk olahan</Link>;
  return products.map((product) => (
    <div className="panel operation-editor" key={product.code}>
      <h3>{product.name}</h3>
      <p>{formatNumber(product.availableUnits)} {product.unit} tersedia</p>
      {product.availableUnits > 0 && <ProcessedExitForm product={product} onSaved={onSaved} />}
    </div>
  ));
}

export function ProcessedStockPage({ onSaved }: { onSaved: () => void }) {
  const [search] = useSearchParams();
  const date = search.get("tanggal");
  const batch = search.get("batch");
  const list = usePages<ProcessedBatch>("/api/drying", { date, batch });
  const { data: products, error, reload } = useApiData<ProcessedStock[]>("/api/drying/stock");
  const showToast = useToast();

  function saved(status: string) {
    showToast("success", status);
    list.reload();
    reload();
    onSaved();
  }

  return (
    <>
      <PageHeading title="Olahan sisa roti" description="Konfirmasi hasil olahan dan catat stok keluar dalam satuan setiap produk." />
      <div className="operation-flow">
        <div className="two-column-layout">
          <section className="operation-editor" aria-labelledby="processed-batches">
            <h2 id="processed-batches">Antrean dan hasil olahan</h2>
            {(date || batch) && <Link to="/roti-kering">Tampilkan semua olahan</Link>}
            <PagedList list={list} label="olahan" empty={<p className="state-panel">Belum ada olahan untuk ditampilkan.</p>}>
              {(batches) => batches.map((item) => <BatchCard key={item.id} batch={item} onSaved={saved} />)}
            </PagedList>
          </section>
          <section className="operation-editor" aria-labelledby="processed-stock">
            <h2 id="processed-stock">Stok olahan</h2>
            {error || !products ? <PageState error={error} retry={reload} /> : <StockList products={products} onSaved={saved} />}
          </section>
        </div>
        <div className="closing-footer">
          <Link className="button button--outline" to="/tutup-hari">Kembali ke tutup hari</Link>
          <Link className="button button--primary" to="/laporan">Buka laporan</Link>
        </div>
      </div>
    </>
  );
}
