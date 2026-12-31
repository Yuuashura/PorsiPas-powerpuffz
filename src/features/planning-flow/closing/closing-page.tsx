import { Link } from "react-router-dom";
import type { ClosingData } from "../../../../shared/closing";
import { PageHeading } from "../../../components/page-heading";
import { PageState, StatePanel } from "../../../components/page-state";
import { useApiData, type ApiData } from "../../../lib/api";
import { NoProducts } from "../no-products";
import { ClosingForm } from "./closing-form";
import { NextDay } from "./next-day";

function ClosingHeading({ day, timezone }: { day?: ClosingData | null; timezone: string }) {
  return (
    <PageHeading title="Tutup hari" description={day?.closed ? "Hari sudah ditutup. Hasil pemilahan sudah tersimpan."
      : "Hitung roti yang tersisa di toko. Cocokkan hasil hitung fisik dengan sisa tercatat untuk tiap produk, lalu pilah rotinya."}
      actions={day?.closed && <div className="page-heading__actions">
        <NextDay closedDate={day.businessDate} timezone={timezone} />
        <Link className="button button--primary" to={`/laporan?tanggal=${day.businessDate}`}>Lihat laporan hari ini</Link>
      </div>} />
  );
}

/** A failed reload keeps the form, because it still holds what the staff have typed. */
function ClosingContent({ closing: { data: day, error, loading, reload } }: { closing: ApiData<ClosingData | null> }) {
  if (day === undefined || (error && !day)) return <PageState error={error} retry={reload} />;
  if (!day) return <NoProducts>Tambahkan produk roti sebelum menutup hari.</NoProducts>;
  if (!day.closed && day.items.some((item) => !item.morningConfirmed)) return (
    <StatePanel>
      <h2>Konfirmasi stok pagi sebelum menutup hari</h2>
      <Link className="button button--primary" to="/stok-pagi">Periksa stok pagi</Link>
    </StatePanel>
  );
  return <ClosingForm key={`${day.businessDate}-${day.closed}`} day={day} error={error} loading={loading} reload={reload} />;
}

export function ClosingPage({ timezone }: { timezone: string }) {
  const closing = useApiData<ClosingData | null>("/api/closing");
  return (
    <>
      <ClosingHeading day={closing.data} timezone={timezone} />
      <ClosingContent closing={closing} />
    </>
  );
}
