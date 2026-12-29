import { Link } from "react-router-dom";

type LoadState = { error: string; retry: () => void };

export function PageState({ error, retry }: LoadState) {
  if (!error) {
    return <p className="state-panel" role="status">Memuat data…</p>;
  }

  return (
    <div className="state-panel" role="alert">
      <p>{error}</p>
      <button className="button button--outline" type="button" onClick={retry}>Coba lagi</button>
    </div>
  );
}

/** The date can come from the address bar. Asking again for a date that does not exist would never help. */
export function ReportState({ dated, ...state }: LoadState & { dated: boolean }) {
  return <>
    <PageState {...state} />
    {state.error && dated && <p className="notice"><Link to="/laporan">Buka laporan terbaru</Link></p>}
  </>;
}

/** A failed refresh must not take away what the staff have already typed, so the form stays and this explains why it is old. */
export function OutdatedNotice({ error, retry }: LoadState) {
  if (!error) return null;
  return (
    <div className="notice notice--error outdated-notice" role="alert">
      <p>Data terbaru belum dapat dimuat. Isianmu tetap tersedia. {error}</p>
      <button className="button button--outline" type="button" onClick={retry}>Muat ulang data</button>
    </div>
  );
}

export function PageNotFound() {
  return <div className="state-panel"><h1>Halaman tidak ditemukan</h1><Link to="/">Kembali ke dasbor</Link></div>;
}
