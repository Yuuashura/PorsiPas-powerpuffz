import { Link } from "react-router-dom";
import type { DashboardData } from "../../../../shared/contracts";
import { DashboardHeading } from "../../../components/dashboard-heading";
import { ProductCard } from "../../../components/product-card";
import { formatDate, formatNumber } from "../../../lib/format";
import { DailyFlowGuide } from "../daily-flow-guide";
import { bakerySetupSteps, nextDailyAction } from "../daily-steps";

function SetupGuide({ setup }: { setup: DashboardData["setup"] }) {
  const steps = bakerySetupSteps(setup);
  if (steps.every(({ done }) => done)) return null;
  return <section className="panel operation-editor">
    <h2>Siapkan bakery</h2>
    <ol className="setup-steps">{steps.map(({ label, path, done }) =>
      <li key={path}><Link to={path}>{label}</Link><span>{done ? "Selesai" : "Perlu diisi"}</span></li>)}</ol>
  </section>;
}

function PlannedBreads({ products }: { products: DashboardData["products"] }) {
  return (
    <section className="daily-production" aria-labelledby="bread-plan-title">
      <div className="daily-production-heading">
        <h2 id="bread-plan-title">Roti yang akan dibuat</h2>
        <Link className="button button--outline" to="/rencana-produksi">Buka rencana produksi</Link>
      </div>
      {products.length ? (
        <div className="product-grid">
          {products.map((product) => <ProductCard key={product.code} product={product} heading="h3">
            <dl className="product-amount">
              <div><dt className="sr-only">Jumlah produksi</dt><dd>{formatNumber(product.plannedUnits)} roti</dd></div>
              <div><dt className="sr-only">Jumlah loyang</dt><dd>{formatNumber(product.plannedTrays)} loyang</dd></div>
            </dl>
            <p className="product-meta muted">
              {product.forecastUnits !== null && <span>Perkiraan {formatNumber(product.forecastUnits)}</span>}
              <span>Stok pagi {formatNumber(product.morningUnits)}</span>
            </p>
          </ProductCard>)}
        </div>
      ) : <p className="state-panel">Belum ada produk dalam rencana produksi hari ini.</p>}
    </section>
  );
}

function stockHeading({ closed, morningConfirmed }: DashboardData) {
  if (closed) return "Hari sudah ditutup";
  return morningConfirmed ? "Stok siap jual" : "Stok pagi perlu diperiksa";
}

function StockNotes({ data }: { data: DashboardData }) {
  const { closed, morningConfirmed, soldUnits, availableUnits, processedProducts } = data;
  return (
    <section className="dashboard-notes" aria-label="Status stok">
      <div className={`notice${morningConfirmed && !closed ? " notice--success" : ""}`}>
        <h2>{stockHeading(data)}</h2>
        <p>{formatNumber(soldUnits)} roti terjual · {formatNumber(availableUnits)} roti siap dijual.</p>
        <Link to="/tutup-hari">Buka tutup hari <span aria-hidden="true">→</span></Link>
      </div>
      <div className="notice">
        <h2>Stok olahan</h2>
        {processedProducts.length ? <ul>{processedProducts.map(({ code, name, availableUnits: units, unit }) =>
          <li key={code}>{name} · {formatNumber(units)} {unit}</li>)}</ul> : <p>Belum ada produk olahan.</p>}
        <Link to="/roti-kering">Buka pengolahan <span aria-hidden="true">→</span></Link>
      </div>
    </section>
  );
}

export function Dashboard({ data }: { data: DashboardData }) {
  const scheduled = data.products.filter((product) => product.plannedTrays > 0);
  const totalRoti = scheduled.reduce((sum, product) => sum + product.plannedUnits, 0);
  const totalLoyang = scheduled.reduce((sum, product) => sum + product.plannedTrays, 0);
  const next = nextDailyAction(data);

  return (
    <>
      <DashboardHeading title="Dasbor hari ini" nextAction={next} products={scheduled}
        description={`${data.businessDate ? formatDate(data.businessDate) : "Belum ada hari operasional"} · ${scheduled.length} produk masuk rencana`} />
      {!data.closed && <SetupGuide setup={data.setup} />}
      <DailyFlowGuide nextPath={next.path} closed={data.closed} />

      <dl className="production-summary">
        <div><dt>Rencana produksi</dt><dd>{formatNumber(totalRoti)} roti</dd></div>
        <div><dt>Kebutuhan oven</dt><dd>{formatNumber(totalLoyang)} loyang</dd></div>
        <div><dt>Stok pagi layak jual</dt><dd>{formatNumber(data.morningUnits)} roti</dd></div>
      </dl>

      <PlannedBreads products={scheduled} />
      <StockNotes data={data} />
    </>
  );
}
