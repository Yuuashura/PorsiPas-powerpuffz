import { Link } from "react-router-dom";
import type { DashboardData, PlannedProduct } from "../../../shared/contracts";
import { ProductPhoto } from "../../components/product-photo";
import { formatDate, formatNumber } from "../../lib/format";

function ProductCard({ product }: { product: PlannedProduct }) {
  return (
    <Link className="product-card catalog-card" to={`/produk/${encodeURIComponent(product.code)}`}>
      <ProductPhoto product={product} />
      <div className="product-card__body">
        <h3>{product.name}</h3>
        <p className="muted product-kind">{[product.kind, product.variety].filter(Boolean).join(" · ")}</p>
        <dl className="product-amount">
          <div><dt className="sr-only">Jumlah produksi</dt><dd>{formatNumber(product.plannedUnits)} roti</dd></div>
          <div><dt className="sr-only">Jumlah loyang</dt><dd>{formatNumber(product.plannedTrays)} loyang</dd></div>
        </dl>
        <p className="product-meta muted">
          {product.forecastUnits !== null && <span>Perkiraan {formatNumber(product.forecastUnits)}</span>}
          <span>Stok awal {formatNumber(product.morningUnits)}</span>
        </p>
      </div>
    </Link>
  );
}

export function Dashboard({ data }: { data: DashboardData }) {
  const scheduled = data.products.filter((product) => product.plannedTrays > 0);
  const totalRoti = scheduled.reduce((sum, product) => sum + product.plannedUnits, 0);
  const totalLoyang = scheduled.reduce((sum, product) => sum + product.plannedTrays, 0);

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Produksi hari ini</h1>
          <p>{data.businessDate ? formatDate(data.businessDate) : "Belum ada hari operasional"} · {scheduled.length} produk masuk rencana</p>
        </div>
        <Link className="button button--primary" to={data.closed ? "/tutup-hari" : data.morningConfirmed ? "/penjualan" : "/stok-pagi"}>
          {data.closed ? "Lihat tutup hari" : data.morningConfirmed ? "Catat penjualan" : "Periksa stok pagi"}
        </Link>
      </header>

      <dl className="production-summary" aria-label="Ringkasan rencana produksi">
        <div><dt>Rencana produksi</dt><dd>{formatNumber(totalRoti)} roti</dd></div>
        <div><dt>Kebutuhan oven</dt><dd>{formatNumber(totalLoyang)} loyang</dd></div>
        <div><dt>Stok pagi terkonfirmasi</dt><dd>{formatNumber(data.morningUnits)} roti</dd></div>
      </dl>

      <section className="bread-plan" aria-labelledby="bread-plan-title">
        <div className="bread-plan-heading">
          <h2 id="bread-plan-title">Roti yang akan dibuat</h2>
          <Link className="button button--outline" to="/rencana-produksi">Buka rencana produksi</Link>
        </div>
        {scheduled.length ? (
          <div className="product-grid">
            {scheduled.map((product) => <ProductCard key={product.code} product={product} />)}
          </div>
        ) : <p className="state-panel">Belum ada produk dalam rencana produksi hari ini.</p>}
      </section>

      <section className="dashboard-notes" aria-label="Status stok">
        <div className={`notice${data.morningConfirmed && !data.closed ? " notice--success" : ""}`}>
          <h2>{data.closed ? "Hari sudah ditutup" : data.morningConfirmed ? "Stok siap jual" : "Stok pagi perlu diperiksa"}</h2>
          <p>{formatNumber(data.soldUnits)} roti terjual · {formatNumber(data.availableUnits)} roti siap dijual.</p>
          <Link to="/tutup-hari">Buka tutup hari <span aria-hidden="true">→</span></Link>
        </div>
        <div className="notice">
          <h2>Stok roti kering</h2>
          <p>{formatNumber(data.dryStockPieces)} keping dari hasil olahan yang sudah dikonfirmasi.</p>
          <Link to="/roti-kering">Buka pengolahan <span aria-hidden="true">→</span></Link>
        </div>
      </section>
    </>
  );
}
