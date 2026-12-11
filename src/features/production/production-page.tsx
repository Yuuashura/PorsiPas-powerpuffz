import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { isOperationCount } from "../../../shared/operations";
import { productionNeed } from "../../../shared/planning";
import { MAX_PLANNED_TRAYS, productionBalance, type ProductionDay, type ProductionProduct } from "../../../shared/production";
import { PageState } from "../../components/page-state";
import { ProductIdentity } from "../../components/product-identity";
import { useApiData } from "../../lib/api";
import { formatNumber } from "../../lib/format";
import { useMaterialStockRefresh } from "../../lib/material-stock-change";
import { useOperationWrite } from "../operations/use-operation-day";
import { StageForm } from "./stage-form";

function PlanForm({ product, date, onSaved }: { product: ProductionProduct; date: string; onSaved: (message: string) => void }) {
  const [trays, setTrays] = useState("");
  const { save, sending, error } = useOperationWrite(date);
  const count = Number(trays);
  const valid = isOperationCount(count) && count >= 1 && count <= MAX_PLANNED_TRAYS;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || sending) return;
    if (await save("production-plan", { productCode: product.code, trays: count })) {
      onSaved(`Rencana ${product.name} tersimpan. Stok berubah setelah hasil dikonfirmasi.`);
    }
  }

  return (
    <form className="operation-editor" onSubmit={submit} aria-busy={sending}>
      <div className="notice">
        <h3>{product.forecastUnits === null ? "Perkiraan belum tersedia" : `Perkiraan permintaan ${formatNumber(product.forecastUnits)} roti`}</h3>
        {product.forecastUnits !== null && (
          <p>Kebutuhan produksi saat ini {formatNumber(productionNeed(product) ?? 0)} roti.</p>
        )}
        <Link to={`/rencana-produksi?produk=${encodeURIComponent(product.code)}`}>Bandingkan pilihan batch</Link>
      </div>
      <label htmlFor="plan-trays">Jumlah loyang rencana</label>
      <div className="quantity-input">
        <input id="plan-trays" type="number" inputMode="numeric" min={1} max={MAX_PLANNED_TRAYS} step={1}
          value={trays} required disabled={sending} onChange={(event) => setTrays(event.target.value)} />
        <span aria-hidden="true">loyang</span>
      </div>
      <p className="muted">{formatNumber(product.unitsPerTray)} roti per loyang. Rencana ini diisi manual.</p>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <button className="button button--primary" type="submit" disabled={!valid || sending}>Simpan rencana</button>
    </form>
  );
}

function ClosePlan({ product, date, remaining, onSaved }: {
  product: ProductionProduct; date: string; remaining: number; onSaved: (message: string) => void;
}) {
  const [review, setReview] = useState(false);
  const { save, sending, error } = useOperationWrite(date);
  if (!review) return <button type="button" className="button button--outline" onClick={() => setReview(true)}>Tutup rencana</button>;
  return (
    <div className="notice plan-close">
      <h3>Tutup rencana {product.name}?</h3>
      <p>{formatNumber(remaining)} roti yang belum jadi dicatat sebagai selisih rencana. Stok siap jual tetap sama.</p>
      {error && <p role="alert">{error}</p>}
      <div>
        <button type="button" className="button button--outline" onClick={() => setReview(false)} disabled={sending}>Kembali</button>
        <button type="button" className="button button--primary" disabled={sending} onClick={async () => {
          if (await save("production-close", { productCode: product.code })) onSaved(`Rencana ${product.name} ditutup.`);
        }}>Ya, tutup rencana</button>
      </div>
    </div>
  );
}

function ProductionEditor({ day, product, onSaved }: {
  day: ProductionDay; product: ProductionProduct; onSaved: (message: string) => void;
}) {
  const plan = product.plan;
  const balance = plan && productionBalance(plan, product.unitsPerTray, product.producedUnits);
  let editor;
  let title = "Konfirmasi tahap berikutnya";
  if (day.closed || plan?.closed) {
    editor = <div className="notice"><h3>Rencana ditutup</h3>
      {balance && <p>{formatNumber(balance.remainingUnits)} roti tidak terealisasi.</p>}</div>;
  } else if (!product.morningConfirmed) {
    editor = <div className="notice"><p>Konfirmasi stok pagi sebelum mulai produksi.</p><Link to="/stok-pagi">Periksa stok pagi</Link></div>;
  } else if (!balance) {
    title = "Buat rencana produksi";
    editor = <PlanForm product={product} date={day.businessDate} onSaved={onSaved} />;
  } else {
    editor = (
      <>
        {balance.remainingTrays > 0 ? (
          <StageForm product={product} date={day.businessDate} remainingTrays={balance.remainingTrays} onSaved={onSaved} />
        ) : <p className="notice">Semua loyang pada rencana sudah dicatat.</p>}
        <ClosePlan product={product} date={day.businessDate} remaining={balance.remainingUnits} onSaved={onSaved} />
      </>
    );
  }

  return <section className="panel production-editor"><h2>{title}</h2><ProductIdentity product={product} />{editor}</section>;
}

function ProductionWorkspace({ day, refresh, productCode }: { day: ProductionDay; refresh: () => void; productCode: string | null }) {
  const [selectedCode, setSelectedCode] = useState(productCode ?? day.products.find(({ plan }) =>
    plan && !plan.closed && plan.usedTrays < plan.plannedTrays)?.code ?? day.products[0].code);
  const [message, setMessage] = useState("");
  const product = day.products.find(({ code }) => code === selectedCode) ?? day.products[0];
  const totals = day.products.reduce((sum, item) => ({
    planned: sum.planned + (item.plan?.plannedTrays ?? 0) * item.unitsPerTray,
    confirmed: sum.confirmed + item.producedUnits,
    pending: sum.pending + (item.plan && !item.plan.closed && !day.closed
      ? Math.max(0, item.plan.plannedTrays - item.plan.usedTrays) * item.unitsPerTray : 0),
  }), { planned: 0, confirmed: 0, pending: 0 });

  return (
    <div className="operation-flow">
      <dl className="panel closing-counts" aria-label="Ringkasan produksi">
        <div><dt>Total rencana</dt><dd>{formatNumber(totals.planned)} roti</dd></div>
        <div><dt>Terkonfirmasi</dt><dd>{formatNumber(totals.confirmed)} roti</dd></div>
        <div><dt>Kapasitas tersisa</dt><dd>{formatNumber(totals.pending)} roti</dd></div>
        <div><dt>Stok {product.name}</dt><dd>{formatNumber(product.availableUnits)} roti</dd></div>
      </dl>
      {message && <p className="notice notice--success" role="status">{message}</p>}
      <div className="sales-layout">
        <section className="panel" aria-labelledby="production-products-title">
          <h2 id="production-products-title">Hasil per produk</h2>
          <table className="operation-table production-table" aria-labelledby="production-products-title">
            <thead><tr><th scope="col">Produk</th><th scope="col">Rencana</th><th scope="col">Jadi</th><th scope="col">Loyang sisa</th></tr></thead>
            <tbody>
              {day.products.map((item) => (
                <tr key={item.code} className={item.code === product.code ? "selected-product" : undefined}>
                  <th scope="row"><button type="button" className="pick-product" aria-label={item.name}
                    aria-pressed={item.code === product.code} onClick={() => { setSelectedCode(item.code); setMessage(""); }}>
                    <ProductIdentity product={item} />
                  </button></th>
                  <td>{item.plan ? formatNumber(item.plan.plannedTrays * item.unitsPerTray) : "—"}</td>
                  <td>{formatNumber(item.producedUnits)}</td>
                  <td>{item.plan?.closed || day.closed ? "Ditutup" : item.plan ? formatNumber(Math.max(0, item.plan.plannedTrays - item.plan.usedTrays)) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <ProductionEditor key={product.code} day={day} product={product} onSaved={(status) => { setMessage(status); refresh(); }} />
      </div>
      {day.stages.length > 0 && (
        <section className="panel" aria-labelledby="stage-history-title">
          <h2 id="stage-history-title">Tahap terkonfirmasi</h2>
          <ul className="stage-history">
            {day.stages.map((stage) => (
              <li key={stage.id}>
                <strong>{day.products.find(({ code }) => code === stage.productCode)?.name}</strong>
                <span>{formatNumber(stage.trays)} loyang · {formatNumber(stage.units)} roti jadi</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <div className="closing-footer operation-footer">
        <Link className="button button--outline" to="/tutup-hari">Tutup hari</Link>
        <Link className="button button--primary" to="/penjualan">Buka penjualan</Link>
      </div>
    </div>
  );
}

export function ProductionPage({ onSaved }: { onSaved: () => void }) {
  const { data, error, reload } = useApiData<ProductionDay | null>("/api/production");
  useMaterialStockRefresh(reload);
  const [search] = useSearchParams();
  const code = search.get("produk");
  return (
    <>
      <header className="page-heading"><div><h1>Konfirmasi produksi</h1>
        <p>Catat tambahan hasil per tahap. Roti yang dikonfirmasi langsung siap dijual.</p>
      </div></header>
      {error || data === undefined ? <PageState error={error} retry={reload} /> : data ? (
        <ProductionWorkspace key={`${data.businessDate}-${code}`} productCode={code} day={data} refresh={() => { reload(); onSaved(); }} />
      ) : <p className="state-panel">Belum ada hari operasional untuk produksi.</p>}
    </>
  );
}
