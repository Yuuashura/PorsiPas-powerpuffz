import { useState } from "react";
import { Link } from "react-router-dom";
import { MAX_BREAD_COUNT, type ProductionDashboard } from "../../../shared/shifts";
import { ProductIdentity } from "../../components/product-identity";
import { formatNumber } from "../../lib/format";
import { useJsonAction } from "../../lib/use-json-action";

function ProductionForm({ data, onSaved }: { data: ProductionDashboard; onSaved: (message: string) => void }) {
  const { send, sending, error } = useJsonAction();
  const [id, setId] = useState(() => crypto.randomUUID());
  return (
    <form className="panel operation-editor" onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const fields = new FormData(form);
      const path = `/api/shifts/${data.businessDate}/${data.shift?.shiftNumber}/production`;
      if (await send(path, { id, productCode: fields.get("product"), producedUnits: Number(fields.get("units")) })) {
        form.reset();
        setId(crypto.randomUUID());
        onSaved("Hasil produksi tersimpan.");
      }
    }}>
      <h2>Catat roti yang selesai dibuat</h2>
      <label className="stacked-field">Jenis roti
        <select name="product" required defaultValue="">
          <option value="" disabled>Pilih roti</option>
          {data.products.map(({ product }) => <option key={product.code} value={product.code}>{product.name}</option>)}
        </select>
      </label>
      <label className="stacked-field">Jumlah roti jadi (buah)
        <input name="units" type="number" inputMode="numeric" required min={1} max={MAX_BREAD_COUNT} step={1} />
      </label>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <button className="button button--primary" type="submit" disabled={sending}>
        {sending ? "Menyimpan…" : "Simpan hasil produksi"}
      </button>
    </form>
  );
}

export function ProductionPage({ data, reload }: { data: ProductionDashboard; reload: () => void }) {
  const { send, sending, error } = useJsonAction();
  const [message, setMessage] = useState("");
  const { shift, products } = data;
  return (
    <>
      <header className="page-heading">
        <div><h1>Produksi</h1><p>{shift?.endedAt ? "Hari produksi sudah ditutup." : shift ? `Shift ${shift.shiftNumber} sedang berjalan.` : "Buka shift pertama untuk mencatat hasil produksi."}</p></div>
        {shift?.endedAt && <Link className="button button--outline" to="/laporan">Lihat laporan</Link>}
      </header>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      {message && <p className="notice notice--success" role="status">{message}</p>}
      {!shift && <button className="button button--primary" type="button" disabled={sending} onClick={async () => {
        if (await send("/api/shifts/start")) reload();
      }}>{sending ? "Membuka…" : "Mulai hari produksi"}</button>}
      {shift && <div className="sales-layout">
        <section className="panel">
          <h2>Hasil shift {shift.shiftNumber}</h2>
          {products.length ? <ul className="stock-history">
            {products.map(({ product, shiftProducedUnits }) => <li key={product.code}>
              <ProductIdentity product={product} /><span>{formatNumber(shiftProducedUnits)} buah</span>
            </li>)}
          </ul> : <p>Tambahkan jenis roti dari menu <Link to="/produk">Produk</Link>.</p>}
        </section>
        {!shift.endedAt && products.length > 0 && <ProductionForm key={`${data.businessDate}/${shift.shiftNumber}`}
          data={data} onSaved={(status) => { setMessage(status); reload(); }} />}
      </div>}
    </>
  );
}
