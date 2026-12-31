import { Link } from "react-router-dom";
import type { ProductionDashboard, ShiftProduct } from "../../../shared/shifts";
import { shiftStatus } from "./shift-status";
import { DashboardHeading } from "../../components/dashboard-heading";
import { StatePanel } from "../../components/page-state";
import { ProductCard } from "../../components/product-card";
import { formatDate, formatNumber } from "../../lib/format";

function ProductionProductCard({ item }: { item: ShiftProduct }) {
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
  const { label, nextAction } = shiftStatus(shift);
  return (
    <>
      <DashboardHeading title="Produksi hari ini" description={formatDate(businessDate)} nextAction={nextAction}
        products={products.map(({ product }) => product)} />
      <dl className="production-summary">
        <div><dt>Produksi aktual</dt><dd>{formatNumber(totalProducedUnits)} roti</dd></div>
        <div><dt>Operasional</dt><dd>{label}</dd></div>
        <div><dt>Olahan menunggu hasil</dt><dd>{formatNumber(pendingBatches)}</dd></div>
      </dl>
      <section className="daily-production" aria-labelledby="bread-today">
        <div className="daily-production-heading">
          <h2 id="bread-today">Hasil per jenis roti</h2>
          {shift && !shift.endedAt && <Link className="button button--outline" to="/ganti-shift">Hitung stok shift</Link>}
        </div>
        {products.length ? <div className="product-grid">
          {products.map((item) => <ProductionProductCard key={item.product.code} item={item} />)}
        </div> : <StatePanel>Tambahkan jenis roti dari menu <Link to="/produk">Produk</Link>.</StatePanel>}
      </section>
      {pendingBatches > 0 && <div className="notice dashboard-follow-up">
        <Link to="/roti-kering">Buka antrean roti kering</Link>
      </div>}
    </>
  );
}
