import { useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import type { BreadLot, SaleSources } from "../../../../shared/bread-stock";
import { isOperationCount, MAX_OPERATION_UNITS, type DayProduct, type OperationDay } from "../../../../shared/operations";
import { PageState } from "../../../components/page-state";
import { ProductIdentity } from "../../../components/product-identity";
import { ProductPicker } from "../../../components/product-picker";
import { QuantityField } from "../../../components/quantity-field";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { useApiData } from "../../../lib/api";
import { formatNumber } from "../../../lib/format";
import { useOperationDay, useOperationWrite } from "./use-operation-day";
import { FifoPreview, SaleCorrections } from "./sale-sources";

type SaleEditorProps = { date: string; product: DayProduct; onSaved: (message: string) => void };

function SaleEditor({ date, product, onSaved, lots, timezone }: SaleEditorProps & { lots: BreadLot[]; timezone: string }) {
  const [quantity, setQuantity] = useState("");
  const [id, setId] = useState(() => crypto.randomUUID());
  const { save, sending } = useOperationWrite(date);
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
      <QuantityField label="Jumlah terjual" unit="roti" min={1} max={Math.min(product.availableUnits, MAX_OPERATION_UNITS)}
        readOnly={sending} value={quantity} onChange={(event) => setQuantity(event.target.value)} aria-describedby="sale-stock" />
      <div className="notice" id="sale-stock">
        <h3>{valid ? `Sisa stok ${formatNumber(product.availableUnits - units)} roti` : `${formatNumber(product.availableUnits)} roti tersedia`}</h3>
        <p>Maksimal sejumlah stok siap jual produk ini.</p>
      </div>
      <FifoPreview lots={lots} units={valid ? units : 0} timezone={timezone} />
      <button className="button button--primary" type="submit" disabled={sending}>
        {sending ? "Menyimpan…" : "Simpan penjualan"}
      </button>
    </form>
  );
}

function MoreTrays({ product }: { product: DayProduct }) {
  if (product.availableUnits > 0 || product.planClosed) return null;
  return <p>
    Masih ada pembeli? <Link className="text-action" to={`/rencana-produksi?produk=${encodeURIComponent(product.code)}`}>Tambah loyang</Link>
  </p>;
}

function StockoutEditor({ date, product, onSaved }: SaleEditorProps) {
  const [quantity, setQuantity] = useState(product.unmetUnits?.toString() ?? "");
  const { save, sending } = useOperationWrite(date);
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
      <QuantityField label="Permintaan yang belum terpenuhi" unit="roti" max={MAX_OPERATION_UNITS} required={false}
        readOnly={sending} placeholder="Belum diketahui" value={quantity} onChange={(event) => setQuantity(event.target.value)}
        hint="Isi 0 jika dipastikan semua permintaan terlayani. Biarkan kosong jika jumlahnya belum diketahui." />
      <div className="notice">
        <h3>Data permintaan {formatNumber(product.soldUnits + (valid ? unmetUnits ?? 0 : 0))} roti</h3>
        <p>{unmetUnits === null ? "Penjualan tercatat dipakai sebagai batas bawah karena permintaan tambahan belum diketahui."
          : `${formatNumber(product.soldUnits)} terjual + ${formatNumber(unmetUnits)} belum terpenuhi.`}</p>
      </div>
      <button className="button button--primary" type="submit" disabled={sending}>
        {sending ? "Menyimpan…" : "Simpan catatan"}
      </button>
      <MoreTrays product={product} />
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

type SelectedSaleProps = { day: OperationDay; product: DayProduct; refresh: () => void; timezone: string };

function SelectedSale(props: SelectedSaleProps) {
  const { day, product } = props;
  const panel = useRef<HTMLElement>(null);
  return (
    <section className="panel" aria-label="Pencatatan penjualan" ref={panel} tabIndex={-1}>
      {day.closed ? <p className="notice">Hari sudah ditutup.</p> : !product.morningConfirmed ? (
        <div className="notice">
          <h2>Konfirmasi stok pagi dulu</h2>
          <p>Penjualan dibuka setelah stok produk diperiksa.</p>
          <Link to="/stok-pagi">Periksa stok pagi</Link>
        </div>
      ) : <ActiveSale {...props} returnFocus={() => panel.current?.focus()} />}
    </section>
  );
}

/** Bread that arrived after a stock-out may have reached the waiting customers, who would then count twice in the forecast. */
function StockoutReview({ product, editing, toggle }: { product: DayProduct; editing: boolean; toggle: () => void }) {
  if (!product.availableUnits || !product.stockout) return null;
  const unmetUnits = product.unmetUnits ?? 0;
  return (
    <div>
      {!editing && unmetUnits > 0 && <p className="notice">
        {formatNumber(unmetUnits)} permintaan yang belum terpenuhi masih dihitung. Perbarui jika pembelinya sudah dilayani.
      </p>}
      <button type="button" className="text-action" onClick={toggle}>
        {editing ? "Kembali ke pencatatan penjualan" : "Perbarui permintaan yang belum terpenuhi"}
      </button>
    </div>
  );
}

function ActiveSale({ day, product, refresh, timezone, returnFocus }: SelectedSaleProps & { returnFocus: () => void }) {
  const showToast = useToast();
  const [editingStockout, setEditingStockout] = useState(false);
  // A new form after each deletion, because the id of a deleted sale cannot be used again.
  const [deletions, setDeletions] = useState(0);
  const endpoint = `/api/operation-days/${day.businessDate}/sale-sources/${encodeURIComponent(product.code)}`;
  const { data, error, reload } = useApiData<SaleSources>(endpoint);

  function saved(status: string) {
    showToast("success", status);
    reload();
    refresh();
  }

  return (
    <>
      {product.availableUnits === 0 || (editingStockout && product.stockout) ? (
        <StockoutEditor date={day.businessDate} product={product} onSaved={saved} />
      ) : <SaleEditor key={deletions} date={day.businessDate} product={product} onSaved={saved} lots={data?.lots ?? []} timezone={timezone} />}
      <StockoutReview product={product} editing={editingStockout} toggle={() => setEditingStockout(!editingStockout)} />
      {data && <SaleCorrections data={data} endpoint={endpoint} reload={reload} timezone={timezone}
        date={day.businessDate} onDeleted={(message) => {
          returnFocus();
          setDeletions(deletions + 1);
          saved(message);
        }} />}
      {error && <p className="notice notice--error" role="alert">{error}</p>}
    </>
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
