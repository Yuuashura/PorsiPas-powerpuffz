import { Link } from "react-router-dom";
import type { ProductionDashboard, ProductionProduct } from "../../../shared/shifts";
import { PageHeading } from "../../components/page-heading";
import { ProductCard } from "../../components/product-card";
import { formatDate, formatNumber } from "../../lib/format";

function ProductionProductCard({ item }: { item: ProductionProduct }) {
  const { product, producedUnits, latestStock } = item;
  return (
    <ProductCard product={product} heading="h3">
      <dl className="product-amount">
        <div><dt className="sr-only">Produksi aktual</dt><dd>{formatNumber(producedUnits)} roti</dd></div>
      </dl>
      <p className="product-meta muted">
        {latestStock === null ? "Belum dihitung" : `Stok setelah pemilahan ${formatNumber(latestStock.carriedUnits)} roti`}
      </p>
    </ProductCard>
  );
}

export function Dashboard({ data: dashboard }: { data: ProductionDashboard }) {
  const { businessDate, shift, products, pendingBatches } = dashboard;
  const totalProducedUnits = products.reduce((sum, { producedUnits }) => sum + producedUnits, 0);
  const shiftStatus = shift?.endedAt ? "Hari ditutup" : shift ? `Shift ${shift.shiftNumber}` : "Belum dimulai";
  return (
    <>
      <PageHeading title="Produksi hari ini" description={formatDate(businessDate)}
        actions={<Link className="button button--primary" to={shift?.endedAt ? "/laporan" : "/produksi"}>
          {shift?.endedAt ? "Buka laporan" : shift ? "Catat hasil produksi" : "Mulai produksi"}
        </Link>} />
      <dl className="production-summary" aria-label="Ringkasan produksi">
        <div><dt>Produksi aktual</dt><dd>{formatNumber(totalProducedUnits)} roti</dd></div>
        <div><dt>Operasional</dt><dd>{shiftStatus}</dd></div>
        <div><dt>Olahan menunggu hasil</dt><dd>{formatNumber(pendingBatches)}</dd></div>
      </dl>
      <section className="daily-production" aria-labelledby="bread-today">
        <div className="daily-production-heading">
          <h2 id="bread-today">Hasil per jenis roti</h2>
          {shift && !shift.endedAt && <Link className="button button--outline" to="/ganti-shift">Hitung stok shift</Link>}
        </div>
        {products.length ? <div className="product-grid">
          {products.map((item) => <ProductionProductCard key={item.product.code} item={item} />)}
        </div> : <p className="state-panel">Tambahkan jenis roti dari menu <Link to="/produk">Produk</Link>.</p>}
      </section>
      {pendingBatches > 0 && <div className="notice dashboard-follow-up">
        <Link to="/roti-kering">Buka antrean roti kering</Link>
      </div>}
    </>
  );
}
