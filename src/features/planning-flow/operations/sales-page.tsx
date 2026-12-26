import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import type { BreadLot, SaleSources } from "../../../../shared/bread-stock";
import { isOperationCount, MAX_OPERATION_UNITS, type DayProduct, type OperationDay } from "../../../../shared/operations";
import { PageState } from "../../../components/page-state";
import { ProductIdentity } from "../../../components/product-identity";
import { ProductPicker } from "../../../components/product-picker";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useApiData } from "../../../lib/api";
import { formatNumber } from "../../../lib/format";
import { useOperationDay, useOperationWrite } from "./use-operation-day";
import { FifoPreview, SaleCorrections } from "./sale-sources";

type SaleEditorProps = { date: string; product: DayProduct; onSaved: (message: string) => void };

function SaleEditor({ date, product, onSaved, lots, timezone }: SaleEditorProps & { lots: BreadLot[]; timezone: string }) {
  const [quantity, setQuantity] = useState("");
  const [id, setId] = useState(() => crypto.randomUUID());
  const { save, sending, error } = useOperationWrite(date);
  const units = Number(quantity);
  const valid = isOperationCount(units) && units > 0 && units <= product.availableUnits;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || sending) return;
    if (await save("sales", { id, productCode: product.code, units })) {
      setId(crypto.randomUUID());
      setQuantity("");
      onSaved(`${formatNumber(units)} ${product.name} tercatat terjual.`);
    }
  }

  return (
    <form className="operation-editor" onSubmit={submit} aria-busy={sending}>
      <h2>Catat penjualan</h2>
      <ProductIdentity product={product} />
      <label htmlFor="sale-quantity">Jumlah terjual</label>
      <div className="quantity-input">
        <input id="sale-quantity" type="number" inputMode="numeric" min={1} step={1}
          max={Math.min(product.availableUnits, MAX_OPERATION_UNITS)} required disabled={sending}
          value={quantity} onChange={(event) => setQuantity(event.target.value)} aria-describedby="sale-stock" />
        <span aria-hidden="true">roti</span>
      </div>
      <div className="notice" id="sale-stock">
        <h3>{valid ? `Sisa stok ${formatNumber(product.availableUnits - units)} roti` : `${formatNumber(product.availableUnits)} roti tersedia`}</h3>
        <p>Maksimal sejumlah stok siap jual produk ini.</p>
      </div>
      <FifoPreview lots={lots} units={valid ? units : 0} timezone={timezone} />
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <button className="button button--primary" type="submit" disabled={!valid || sending}>
        {sending ? "Menyimpan…" : "Simpan penjualan"}
      </button>
    </form>
  );
}

function StockoutEditor({ date, product, onSaved }: SaleEditorProps) {
  const [quantity, setQuantity] = useState(product.unmetUnits?.toString() ?? "");
  const { save, sending, error } = useOperationWrite(date);
  const confirm = useConfirmAction();
  const unmetUnits = quantity === "" ? null : Number(quantity);
  const valid = unmetUnits === null || isOperationCount(unmetUnits);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || sending) return;
    if (!await confirm({
      title: `Simpan catatan stok habis ${product.name}?`,
      description: unmetUnits === null ? "Permintaan tambahan akan dicatat sebagai belum diketahui."
        : `Catatan akan memuat ${formatNumber(unmetUnits)} roti yang permintaannya belum terpenuhi.`,
      confirmLabel: "Simpan catatan",
    })) return;
    if (await save("stockout", { productCode: product.code, unmetUnits })) {
      onSaved(`Catatan stok habis ${product.name} tersimpan.`);
    }
  }

  return (
    <form className="operation-editor" onSubmit={submit} aria-busy={sending}>
      <h2>Catat stok habis</h2>
      <ProductIdentity product={product} />
      <label htmlFor="unmet-quantity">Permintaan yang belum terpenuhi</label>
      <div className="quantity-input">
        <input id="unmet-quantity" type="number" inputMode="numeric" min={0} max={MAX_OPERATION_UNITS} step={1}
          value={quantity} disabled={sending} placeholder="Belum diketahui" aria-describedby="unmet-help"
          onChange={(event) => setQuantity(event.target.value)} />
        <span aria-hidden="true">roti</span>
      </div>
      <p id="unmet-help" className="muted">Isi 0 jika dipastikan semua permintaan terlayani. Biarkan kosong jika jumlahnya belum diketahui.</p>
      <div className="notice">
        <h3>Data permintaan {formatNumber(product.soldUnits + (valid ? unmetUnits ?? 0 : 0))} roti</h3>
        <p>{unmetUnits === null ? "Penjualan tercatat dipakai sebagai batas bawah karena permintaan tambahan belum diketahui."
          : `${formatNumber(product.soldUnits)} terjual + ${formatNumber(unmetUnits)} belum terpenuhi.`}</p>
      </div>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <button className="button button--primary" type="submit" disabled={!valid || sending}>
        {sending ? "Menyimpan…" : "Simpan catatan"}
      </button>
    </form>
  );
}

function StockTable({ day, selectedCode, select }: {
  day: OperationDay;
  selectedCode: string;
  select: (code: string) => void;
}) {
  return (
    <section className="panel" aria-labelledby="sale-stock-title">
      <h2 id="sale-stock-title">Stok siap jual</h2>
      <table className="operation-table sales-table" aria-labelledby="sale-stock-title">
        <thead><tr><th scope="col">Produk</th><th scope="col">Tersedia</th><th scope="col">Terjual</th></tr></thead>
        <tbody>
          {day.products.map((product) => (
            <tr key={product.code}>
              <th scope="row"><ProductPicker product={product} selected={selectedCode === product.code} onSelect={select} /></th>
              <td>{day.closed ? "Ditutup" : product.morningConfirmed ? (
                <span className={`stock-badge stock-badge--${product.availableUnits ? "ready" : "empty"}`}>
                  {product.availableUnits ? `${formatNumber(product.availableUnits)} roti` : "Stok habis"}
                </span>
              ) : "Belum diperiksa"}</td>
              <td>{formatNumber(product.soldUnits)} roti</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted">Pilih produk untuk mencatat penjualan atau permintaan saat stok habis.</p>
    </section>
  );
}

function SelectedSale({ day, product, refresh, timezone }: { day: OperationDay; product: DayProduct; refresh: () => void; timezone: string }) {
  const [message, setMessage] = useState("");
  const [editingStockout, setEditingStockout] = useState(false);
  const endpoint = `/api/operation-days/${day.businessDate}/sale-sources/${encodeURIComponent(product.code)}`;
  const { data, error, reload } = useApiData<SaleSources>(endpoint);

  function saved(status: string) {
    setMessage(status);
    reload();
    refresh();
  }

  return (
    <section className="panel" aria-label="Pencatatan penjualan">
      {message && <p className="notice notice--success sale-status" role="status">{message}</p>}
      {day.closed ? <p className="notice">Hari sudah ditutup.</p> : !product.morningConfirmed ? (
        <div className="notice">
          <h2>Konfirmasi stok pagi dulu</h2>
          <p>Penjualan dibuka setelah stok produk diperiksa.</p>
          <Link to="/stok-pagi">Periksa stok pagi</Link>
        </div>
      ) : product.availableUnits === 0 || editingStockout ? (
        <StockoutEditor date={day.businessDate} product={product} onSaved={saved} />
      ) : <SaleEditor date={day.businessDate} product={product} onSaved={saved} lots={data?.lots ?? []} timezone={timezone} />}
      {!day.closed && product.availableUnits > 0 && product.stockout && (
        <button type="button" className="text-action" onClick={() => setEditingStockout(!editingStockout)}>
          {editingStockout ? "Kembali ke pencatatan penjualan" : "Perbarui permintaan yang belum terpenuhi"}
        </button>
      )}
      {!day.closed && data && <SaleCorrections data={data} endpoint={endpoint} reload={reload} timezone={timezone} />}
      {error && <p className="notice notice--error" role="alert">{error}</p>}
    </section>
  );
}

function SalesDay({ day, refresh, timezone }: { day: OperationDay; refresh: () => void; timezone: string }) {
  const [selectedCode, setSelectedCode] = useState(day.products.find((product) => product.availableUnits > 0)?.code ?? day.products[0].code);
  const product = day.products.find(({ code }) => code === selectedCode) ?? day.products[0];

  return (
    <>
      <div className="two-column-layout">
        <StockTable day={day} selectedCode={product.code} select={setSelectedCode} />
        <SelectedSale key={product.code} day={day} product={product} refresh={refresh} timezone={timezone} />
      </div>
      <div className="closing-footer operation-footer">
        <Link className="button button--outline" to="/">Kembali ke dasbor</Link>
        <Link className="button button--primary" to="/tutup-hari">Ke tutup hari</Link>
      </div>
    </>
  );
}

export function SalesPage({ onSaved, timezone }: { onSaved: () => void; timezone: string }) {
  const { data, error, reload } = useOperationDay();
  return (
    <>
      <header className="page-heading">
        <div><h1>Penjualan hari ini</h1><p>Catat penjualan hingga jumlah stok yang sudah dikonfirmasi layak jual.</p></div>
        <Link className="button button--outline" to="/roti-kering">Stok dan penjualan olahan</Link>
      </header>
      {error || data === undefined ? <PageState error={error} retry={reload} /> : data ? (
        <SalesDay key={data.businessDate} day={data} refresh={() => { reload(); onSaved(); }} timezone={timezone} />
      ) : <p className="state-panel">Belum ada hari operasional untuk penjualan.</p>}
    </>
  );
}
