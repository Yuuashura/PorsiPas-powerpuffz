import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { FORECAST_HISTORY_DAYS, type DemandForecast, type ForecastDay } from "../../../../shared/forecast";
import { isOperationCount, MAX_OPERATION_UNITS } from "../../../../shared/operations";
import { PageState } from "../../../components/page-state";
import { ProductIdentity } from "../../../components/product-identity";
import { useApiData } from "../../../lib/api";
import { formatDate, formatNumber } from "../../../lib/format";
import { useOperationWrite } from "../operations/use-operation-day";
import { HistoryForm } from "./history-form";

const shortDate = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", timeZone: "UTC" });
const average = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

function DemandHistory({ product }: { product: DemandForecast }) {
  const { history, wma } = product;
  const max = Math.max(1, ...history.map(({ demandUnits }) => demandUnits));
  return (
    <section className="panel forecast-history" aria-labelledby="forecast-history-title">
      <ProductIdentity product={product} />
      <h2 id="forecast-history-title">Riwayat permintaan</h2>
      {history.length ? (
        <>
          <ul className="forecast-chart" aria-label="Grafik permintaan dalam roti">
            {history.map(({ businessDate, demandUnits, weight, incomplete }) => (
              <li key={businessDate}>
                <strong>{formatNumber(demandUnits)}<span className="sr-only"> roti{incomplete ? ", batas bawah" : ""}</span></strong>
                <span className="forecast-chart__track" aria-hidden="true">
                  <span className="forecast-chart__fill" style={{ height: `${demandUnits / max * 100}%` }} />
                </span>
                <time dateTime={businessDate}>{shortDate.format(new Date(businessDate))}</time>
                {wma !== null && <small>Bobot {weight}</small>}
              </li>
            ))}
          </ul>
          <details className="forecast-breakdown">
            <summary>Rincian penjualan dan permintaan</summary>
            <ul>
              {history.map(({ businessDate, soldUnits, stockout, unmetUnits, incomplete }) => (
                <li key={businessDate}>
                  <time dateTime={businessDate}>{formatDate(businessDate)}</time>
                  <span>{formatNumber(soldUnits)} terjual{incomplete
                    ? " · Permintaan tambahan belum diketahui"
                    : stockout ? ` · ${formatNumber(unmetUnits ?? 0)} belum terpenuhi` : ""}</span>
                </li>
              ))}
            </ul>
          </details>
        </>
      ) : <p className="notice">Belum ada riwayat operasional untuk produk ini.</p>}
    </section>
  );
}

function ManualForecast({ day, product, onSaved }: { day: ForecastDay; product: DemandForecast; onSaved: () => void }) {
  const [units, setUnits] = useState(product.manualUnits?.toString() ?? "");
  const [message, setMessage] = useState("");
  const { save, sending, error } = useOperationWrite(day.businessDate);
  const ready = units !== "" && isOperationCount(Number(units));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || sending || day.closed) return;
    if (await save("forecast", { productCode: product.code, units: Number(units) })) {
      setMessage("Perkiraan manual tersimpan.");
      onSaved();
    }
  }

  return (
    <form className="operation-editor" onSubmit={submit} aria-busy={sending}>
      <div className="notice forecast-notice">
        <h3>Data {product.history.length} dari {FORECAST_HISTORY_DAYS} hari</h3>
        <p>Perkiraan otomatis tersedia setelah riwayat operasional produk cukup.</p>
      </div>
      {day.closed ? (
        <p>{product.estimateUnits === null ? "Belum ada perkiraan manual." : `${formatNumber(product.estimateUnits)} roti · Perkiraan manual`}</p>
      ) : (
        <>
          <label htmlFor="forecast-units">Perkiraan permintaan</label>
          <div className="quantity-input">
            <input id="forecast-units" type="number" inputMode="numeric" min={0} max={MAX_OPERATION_UNITS} step={1}
              value={units} onChange={(event) => { setUnits(event.target.value); setMessage(""); }} required disabled={sending} />
            <span aria-hidden="true">roti</span>
          </div>
          {error && <p className="notice notice--error" role="alert">{error}</p>}
          {message && <p className="notice notice--success" role="status">{message}</p>}
          <button type="submit" className="button button--primary" disabled={!ready || sending}>
            {sending ? "Menyimpan…" : "Simpan perkiraan"}
          </button>
        </>
      )}
    </form>
  );
}

function ForecastResult({ day, product, onSaved }: { day: ForecastDay; product: DemandForecast; onSaved: () => void }) {
  const { wma, sma, estimateUnits, history } = product;
  const automatic = wma !== null && sma !== null && estimateUnits !== null;
  return (
    <aside className="panel forecast-result" aria-labelledby="forecast-result-title">
      <h2 id="forecast-result-title">{automatic ? "Perkiraan otomatis" : "Perkiraan manual"}</h2>
      {automatic ? (
        <>
          <div className="notice forecast-estimate">
            <span>Perkiraan untuk rencana</span>
            <strong>{formatNumber(estimateUnits)} roti</strong>
          </div>
          <dl>
            <div><dt>WMA</dt><dd>{average.format(wma)} roti</dd></div>
            <div><dt>SMA pembanding</dt><dd>{average.format(sma)} roti</dd></div>
          </dl>
          <p className="muted">WMA memberi bobot 1–7 dari catatan terlama ke terbaru.</p>
          {history.some(({ incomplete }) => incomplete) && (
            <p className="notice forecast-notice">Sebagian angka memakai penjualan sebagai batas bawah karena permintaan tambahan belum diketahui.</p>
          )}
        </>
      ) : <ManualForecast day={day} product={product} onSaved={onSaved} />}
    </aside>
  );
}

export function ForecastPage({ onSaved }: { onSaved: () => void }) {
  const { data, error, reload } = useApiData<ForecastDay | null>("/api/forecast");
  const [search, setSearch] = useSearchParams();
  const product = data?.products.find(({ code }) => code === search.get("produk")) ?? data?.products[0];
  return (
    <>
      <header className="page-heading">
        <div><h1>Perkiraan permintaan</h1><p>Gunakan tujuh catatan operasional terbaru untuk setiap produk.</p></div>
      </header>
      {error || data === undefined ? <PageState error={error} retry={reload} /> : data && product ? (
        <div className="operation-flow">
          <label className="forecast-selector">
            <span>Pilih produk</span>
            <select value={product.code} onChange={(event) => setSearch({ produk: event.target.value })}>
              {data.products.map(({ code, name }) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
          <div className="two-column-layout">
            <DemandHistory product={product} />
            <ForecastResult key={`${data.businessDate}-${product.code}`} day={data} product={product}
              onSaved={() => { reload(); onSaved(); }} />
          </div>
          {!data.closed && <HistoryForm key={`${data.businessDate}-${product.code}`} date={data.businessDate}
            productCode={product.code} onSaved={() => { reload(); onSaved(); }} />}
          <div className="notice">
            <h2>Dasar perhitungan</h2>
            <p>Permintaan harian menjumlahkan penjualan dan permintaan yang masih belum terpenuhi saat tutup.</p>
          </div>
          <div className="closing-footer operation-footer">
            <Link className="button button--primary" to={`/rencana-produksi?produk=${encodeURIComponent(product.code)}`}>Buka rencana produksi</Link>
          </div>
        </div>
      ) : <p className="state-panel">Belum ada produk untuk diperkirakan.</p>}
    </>
  );
}
