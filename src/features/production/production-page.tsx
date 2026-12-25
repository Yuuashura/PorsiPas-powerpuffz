import { useState } from "react";
import { Link } from "react-router-dom";
import { MAX_RECORDED_UNIT_COUNT, type ProductionDashboard, type ProductionProduct } from "../../../shared/shifts";
import { PageHeading } from "../../components/page-heading";
import { ProductIdentity } from "../../components/product-identity";
import { QuantityField } from "../../components/quantity-field";
import { formatNumber } from "../../lib/format";
import { useJsonAction } from "../../lib/use-json-action";

function ProductionForm({ businessDate, shiftNumber, products, onSaved }: {
  businessDate: string; shiftNumber: number; products: ProductionProduct[]; onSaved: (message: string) => void;
}) {
  const { send, sending, error } = useJsonAction();
  const [productionEntryId, setProductionEntryId] = useState(() => crypto.randomUUID());
  return (
    <form className="panel operation-editor" onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const formFields = new FormData(form);
      const path = `/api/shifts/${businessDate}/${shiftNumber}/production`;
      const producedUnits = Number(formFields.get("units"));
      if (await send(path, { id: productionEntryId, productCode: formFields.get("product"), producedUnits })) {
        form.reset();
        setProductionEntryId(crypto.randomUUID());
        onSaved("Hasil produksi tersimpan.");
      }
    }}>
      <h2>Catat roti yang selesai dibuat</h2>
      <label className="stacked-field">Jenis roti
        <select name="product" required defaultValue="">
          <option value="" disabled>Pilih roti</option>
          {products.map(({ product }) => <option key={product.code} value={product.code}>{product.name}</option>)}
        </select>
      </label>
      <QuantityField label="Jumlah roti jadi (buah)" name="units" min={1} max={MAX_RECORDED_UNIT_COUNT} />
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <button className="button button--primary" type="submit" disabled={sending}>
        {sending ? "Menyimpan…" : "Simpan hasil produksi"}
      </button>
    </form>
  );
}

export function ProductionPage({ data: dashboard, reload }: { data: ProductionDashboard; reload: () => void }) {
  const { send, sending, error } = useJsonAction();
  const [message, setMessage] = useState("");
  const { shift, products, businessDate } = dashboard;
  const shiftDescription = shift?.endedAt ? "Hari produksi sudah ditutup."
    : shift ? `Shift ${shift.shiftNumber} sedang berjalan.` : "Buka shift pertama untuk mencatat hasil produksi.";
  return (
    <>
      <PageHeading title="Produksi" description={shiftDescription}
        actions={shift?.endedAt && <Link className="button button--outline" to="/laporan">Lihat laporan</Link>} />
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {message && <p className="notice notice--success" role="status">{message}</p>}
      {!shift && <button className="button button--primary" type="button" disabled={sending} onClick={async () => {
        if (await send("/api/shifts/start")) reload();
      }}>{sending ? "Membuka…" : "Mulai hari produksi"}</button>}
      {shift && <div className="two-column-layout">
        <section className="panel">
          <h2>Hasil shift {shift.shiftNumber}</h2>
          {products.length ? <ul className="stock-history">
            {products.map(({ product, shiftProducedUnits }) => <li key={product.code}>
              <ProductIdentity product={product} /><span>{formatNumber(shiftProducedUnits)} buah</span>
            </li>)}
          </ul> : <p>Tambahkan jenis roti dari menu <Link to="/produk">Produk</Link>.</p>}
        </section>
        {!shift.endedAt && products.length > 0 && <ProductionForm key={`${businessDate}/${shift.shiftNumber}`}
          businessDate={businessDate} shiftNumber={shift.shiftNumber} products={products}
          onSaved={(message) => { setMessage(message); reload(); }} />}
      </div>}
    </>
  );
}
