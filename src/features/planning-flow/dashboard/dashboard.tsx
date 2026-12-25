import { Link } from "react-router-dom";
import type { DashboardData } from "../../../../shared/contracts";
import { ProductCard } from "../../../components/product-card";
import { formatDate, formatNumber } from "../../../lib/format";

function SetupGuide({ setup }: { setup: DashboardData["setup"] }) {
  const steps = [
    { title: "Atur kapasitas oven", path: "/pengaturan", done: setup.trayCapacity !== null },
    { title: "Daftarkan bahan dan harga", path: "/persediaan", done: setup.hasMaterials },
    { title: "Daftarkan produk dan resep", path: "/produk", done: setup.hasRecipes },
  ];
  if (steps.every(({ done }) => done)) return null;
  return <section className="panel operation-editor">
    <h2>Siapkan bakery</h2>
    <ol className="setup-steps">{steps.map(({ title, path, done }) =>
      <li key={path}><Link to={path}>{title}</Link><span>{done ? "Selesai" : "Perlu diisi"}</span></li>)}</ol>
  </section>;
}

export function Dashboard({ data }: { data: DashboardData }) {
  const scheduled = data.products.filter((product) => product.plannedTrays > 0);
  const totalRoti = scheduled.reduce((sum, product) => sum + product.plannedUnits, 0);
  const totalLoyang = scheduled.reduce((sum, product) => sum + product.plannedTrays, 0);
  const [nextPath, nextLabel] = data.closed ? ["/tutup-hari", "Lihat tutup hari"]
    : !data.morningConfirmed ? ["/stok-pagi", "Periksa stok pagi"]
      : scheduled.length ? ["/produksi", "Buka produksi"] : ["/perkiraan", "Buka perkiraan"];

  return (
    <>
      <header className="page-heading">
        <div>
          <h1>Produksi hari ini</h1>
          <p>{data.businessDate ? formatDate(data.businessDate) : "Belum ada hari operasional"} · {scheduled.length} produk masuk rencana</p>
        </div>
        <Link className="button button--primary" to={nextPath}>{nextLabel}</Link>
      </header>
      <SetupGuide setup={data.setup} />

      <dl className="production-summary" aria-label="Ringkasan rencana produksi">
        <div><dt>Rencana produksi</dt><dd>{formatNumber(totalRoti)} roti</dd></div>
        <div><dt>Kebutuhan oven</dt><dd>{formatNumber(totalLoyang)} loyang</dd></div>
        <div><dt>Stok pagi terkonfirmasi</dt><dd>{formatNumber(data.morningUnits)} roti</dd></div>
      </dl>

      <section className="daily-production" aria-labelledby="bread-plan-title">
        <div className="daily-production-heading">
          <h2 id="bread-plan-title">Roti yang akan dibuat</h2>
          <Link className="button button--outline" to="/rencana-produksi">Buka rencana produksi</Link>
        </div>
        {scheduled.length ? (
          <div className="product-grid">
            {scheduled.map((product) => <ProductCard key={product.code} product={product} heading="h3">
              <dl className="product-amount">
                <div><dt className="sr-only">Jumlah produksi</dt><dd>{formatNumber(product.plannedUnits)} roti</dd></div>
                <div><dt className="sr-only">Jumlah loyang</dt><dd>{formatNumber(product.plannedTrays)} loyang</dd></div>
              </dl>
              <p className="product-meta muted">
                {product.forecastUnits !== null && <span>Perkiraan {formatNumber(product.forecastUnits)}</span>}
                <span>Stok awal {formatNumber(product.morningUnits)}</span>
              </p>
            </ProductCard>)}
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
          <h2>Stok olahan</h2>
          {data.processedProducts.length ? <ul>{data.processedProducts.map(({ code, name, availableUnits, unit }) =>
            <li key={code}>{name} · {formatNumber(availableUnits)} {unit}</li>)}</ul> : <p>Belum ada produk olahan.</p>}
          <Link to="/roti-kering">Buka pengolahan <span aria-hidden="true">→</span></Link>
        </div>
      </section>
    </>
  );
}
