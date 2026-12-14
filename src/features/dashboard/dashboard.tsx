import { Link } from "react-router-dom";
import type { ProductionDashboard, ProductionProduct } from "../../../shared/shifts";
import { ProductPhoto } from "../../components/product-photo";
import { formatDate, formatNumber } from "../../lib/format";

function BreadCard({ item }: { item: ProductionProduct }) {
  const { product, producedUnits, latestStock } = item;
  return (
    <Link className="product-card catalog-card" to={`/produk/${product.code}`}>
      <ProductPhoto product={product} />
      <div className="product-card__body">
        <h3>{product.name}</h3>
        <p className="muted product-kind">{[product.kind, product.variety].filter(Boolean).join(" · ")}</p>
        <dl className="product-amount">
          <div><dt className="sr-only">Produksi aktual</dt><dd>{formatNumber(producedUnits)} roti</dd></div>
        </dl>
        <p className="product-meta muted">
          {latestStock === null ? "Belum dihitung" : `Stok setelah pemilahan ${formatNumber(latestStock.carriedUnits)} roti`}
        </p>
      </div>
    </Link>
  );
}

export function Dashboard({ data }: { data: ProductionDashboard }) {
  const { businessDate, shift, products, pendingBatches } = data;
  const total = products.reduce((sum, { producedUnits }) => sum + producedUnits, 0);
  const status = shift?.endedAt ? "Hari ditutup" : shift ? `Shift ${shift.shiftNumber}` : "Belum dimulai";
  return (
    <>
      <header className="page-heading">
        <div><h1>Produksi hari ini</h1><p>{formatDate(businessDate)}</p></div>
        <Link className="button button--primary" to={shift?.endedAt ? "/laporan" : "/produksi"}>
          {shift?.endedAt ? "Buka laporan" : shift ? "Catat hasil produksi" : "Mulai produksi"}
        </Link>
      </header>
      <dl className="production-summary" aria-label="Ringkasan produksi">
        <div><dt>Produksi aktual</dt><dd>{formatNumber(total)} roti</dd></div>
        <div><dt>Operasional</dt><dd>{status}</dd></div>
        <div><dt>Olahan menunggu hasil</dt><dd>{formatNumber(pendingBatches)}</dd></div>
      </dl>
      <section className="bread-plan" aria-labelledby="bread-today">
        <div className="bread-plan-heading">
          <h2 id="bread-today">Hasil per jenis roti</h2>
          {shift && !shift.endedAt && <Link className="button button--outline" to="/ganti-shift">Hitung stok shift</Link>}
        </div>
        {products.length ? <div className="product-grid">
          {products.map((item) => <BreadCard key={item.product.code} item={item} />)}
        </div> : <p className="state-panel">Tambahkan jenis roti dari menu <Link to="/produk">Produk</Link>.</p>}
      </section>
      {pendingBatches > 0 && <div className="notice dashboard-follow-up">
        <Link to="/roti-kering">Buka antrean roti kering</Link>
      </div>}
    </>
  );
}
