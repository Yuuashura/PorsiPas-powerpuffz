import type { ComponentPropsWithoutRef } from "react";
import { Link } from "react-router-dom";
import { BreadDoodle, type BreadName } from "./bread-doodles";

type LoadState = { error: string; retry: () => void };

/** Stands where a page or a list has nothing to show. The drawing only keeps the text company. */
export function StatePanel({ bread = "slice", children, ...panel }: { bread?: BreadName } & ComponentPropsWithoutRef<"div">) {
  return <div className="state-panel" {...panel}><BreadDoodle bread={bread} /><div>{children}</div></div>;
}

export function PageState({ error, retry }: LoadState) {
  if (!error) return <StatePanel bread="bun" role="status">Memuat data…</StatePanel>;
  return (
    <StatePanel role="alert">
      <p>{error}</p>
      <button className="button button--outline" type="button" onClick={retry}>Coba lagi</button>
    </StatePanel>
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
  return <StatePanel><h1>Halaman tidak ditemukan</h1><Link to="/">Kembali ke dasbor</Link></StatePanel>;
}
