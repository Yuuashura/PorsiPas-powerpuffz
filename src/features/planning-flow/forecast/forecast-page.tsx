import { Link, useSearchParams } from "react-router-dom";
import type { ForecastDay } from "../../../../shared/forecast";
import { PageHeading } from "../../../components/page-heading";
import { OutdatedNotice, PageState } from "../../../components/page-state";
import { SearchSelect } from "../../../components/search-select";
import { useApiData } from "../../../lib/api";
import { NoProducts } from "../no-products";
import { DemandHistory } from "./demand-history";
import { ForecastResult } from "./forecast-result";
import { HistoryForm } from "./history-form";

function ForecastWorkspace({ day, refresh }: { day: ForecastDay; refresh: () => void }) {
  const [search, setSearch] = useSearchParams();
  const { products, businessDate, closed } = day;
  const product = products.find(({ code }) => code === search.get("produk")) ?? products[0];
  const formKey = `${businessDate}-${product.code}`;
  return (
    <div className="operation-flow">
      <SearchSelect label="Pilih produk" placeholder="Cari nama atau kode" value={product.code}
        choices={products.map(({ code, name }) => ({ value: code, label: name, detail: code }))} onChange={(code) => setSearch({ produk: code })} />
      <div className="two-column-layout">
        <DemandHistory product={product} />
        <ForecastResult key={formKey} day={day} product={product} onSaved={refresh} />
      </div>
      {!closed && <HistoryForm key={formKey} date={businessDate} productCode={product.code} onSaved={refresh} />}
      <div className="notice">
        <h2>Dasar perhitungan</h2>
        <p>Permintaan harian menjumlahkan penjualan dan permintaan yang masih belum terpenuhi saat tutup.</p>
      </div>
      <div className="closing-footer operation-footer">
        <Link className="button button--primary" to={`/rencana-produksi?produk=${encodeURIComponent(product.code)}`}>Buka rencana produksi</Link>
      </div>
    </div>
  );
}

function ForecastContent() {
  const { data: day, error, reload } = useApiData<ForecastDay | null>("/api/forecast");
  if (day === undefined || (error && !day)) return <PageState error={error} retry={reload} />;
  if (!day?.products.length) return <NoProducts>Tambahkan produk roti untuk mulai memperkirakan permintaan.</NoProducts>;
  return <>
    <OutdatedNotice error={error} retry={reload} />
    <ForecastWorkspace day={day} refresh={reload} />
  </>;
}

export function ForecastPage() {
  return (
    <>
      <PageHeading title="Perkiraan permintaan"
        description="Taksir jumlah roti yang diminta pelanggan hari ini dari tujuh catatan operasional terbaru." />
      <ForecastContent />
    </>
  );
}
