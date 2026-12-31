import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { SaleSources } from "../../../../shared/bread-stock";
import type { DayProduct, OperationDay } from "../../../../shared/operations";
import { useToast } from "../../../components/action-toast";
import { PageHeading } from "../../../components/page-heading";
import { OutdatedNotice, PageState } from "../../../components/page-state";
import { productRow, SelectionTable } from "../../../components/selection-table";
import { useApiData } from "../../../lib/api";
import { formatNumber } from "../../../lib/format";
import { useStockRefresh } from "../../../lib/stock-refresh";
import { NoProducts } from "../no-products";
import { SaleEditor, StockoutEditor } from "./sale-editors";
import { SaleCorrections } from "./sale-sources";
import { useOperationDay } from "./use-operation-day";

function Availability({ closed, product: { morningConfirmed, availableUnits } }: { closed: boolean; product: DayProduct }) {
  if (closed) return "Ditutup";
  if (!morningConfirmed) return "Belum diperiksa";
  return (
    <span className={`stock-badge stock-badge--${availableUnits ? "ready" : "empty"}`}>
      {availableUnits ? `${formatNumber(availableUnits)} roti` : "Stok habis"}
    </span>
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
      <SelectionTable titleId="sale-stock-title" columns={["Tersedia", "Terjual"]} selected={selectedCode} onSelect={select}
        rows={day.products.map((product) => productRow(product, [
          <Availability key="available" closed={day.closed} product={product} />, `${formatNumber(product.soldUnits)} roti`,
        ]))} />
      <p className="muted">Pilih produk untuk mencatat penjualan atau permintaan saat stok habis.</p>
    </section>
  );
}

type SelectedSaleProps = { day: OperationDay; product: DayProduct; refresh: () => void; timezone: string };

/** Why nothing can be sold yet or any more. */
function ClosedSale({ dayClosed }: { dayClosed: boolean }) {
  if (dayClosed) return <p className="notice">Hari sudah ditutup.</p>;
  return (
    <div className="notice">
      <h2>Konfirmasi stok pagi dulu</h2>
      <p>Penjualan dibuka setelah stok produk diperiksa.</p>
      <Link to="/stok-pagi">Periksa stok pagi</Link>
    </div>
  );
}

function SelectedSale(props: SelectedSaleProps) {
  const { day, product } = props;
  const panel = useRef<HTMLElement>(null);
  const open = product.morningConfirmed && !day.closed;
  return (
    <section className="panel" aria-label="Pencatatan penjualan" ref={panel} tabIndex={-1}>
      {open ? <ActiveSale {...props} returnFocus={() => panel.current?.focus()} /> : <ClosedSale dayClosed={day.closed} />}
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
  useStockRefresh(reload);

  function reread() {
    reload();
    refresh();
  }

  function saved(status: string) {
    showToast("success", status);
    reread();
  }

  return (
    <>
      {product.availableUnits === 0 || (editingStockout && product.stockout) ? (
        <StockoutEditor date={day.businessDate} product={product} onSaved={saved} onRefused={reread} />
      ) : <SaleEditor key={deletions} date={day.businessDate} product={product} onSaved={saved} onRefused={reread} lots={data?.lots ?? []} timezone={timezone} />}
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
      <div className="page-actions operation-footer">
        <Link className="button button--outline" to="/">Kembali ke dasbor</Link>
        <Link className="button button--primary" to="/tutup-hari">Ke tutup hari</Link>
      </div>
    </>
  );
}

function SalesContent({ timezone }: { timezone: string }) {
  const { data: day, error, reload } = useOperationDay();
  if (day === undefined || (error && !day)) return <PageState error={error} retry={reload} />;
  if (!day?.products.length) return <NoProducts>Tambahkan produk roti sebelum mencatat penjualan.</NoProducts>;
  return <>
    <OutdatedNotice error={error} retry={reload} />
    <SalesDay key={day.businessDate} day={day} refresh={reload} timezone={timezone} />
  </>;
}

export function SalesPage({ timezone }: { timezone: string }) {
  return (
    <>
      <PageHeading title="Penjualan hari ini" description="Catat penjualan hingga jumlah stok yang sudah dikonfirmasi layak jual."
        actions={<Link className="button button--outline" to="/roti-kering">Stok dan penjualan olahan</Link>} />
      <SalesContent timezone={timezone} />
    </>
  );
}
