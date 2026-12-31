import { useRef, type ReactNode } from "react";
import type { Pages } from "../lib/use-pages";
import { ListMotion } from "./list-motion";
import { PageState } from "./page-state";

/**
 * Shows one page of a list with its page buttons. A list that fits on one page has none.
 * The list itself stays while it is empty, because entries only fade out of a list that is still there.
 */
export function PagedList<Row>({ list, label, empty, children }: {
  list: Pages<Row>; label: string; empty: ReactNode; children: (rows: Row[]) => ReactNode;
}) {
  const top = useRef<HTMLDivElement>(null);
  const { data, error, reload, openPage } = list;
  if (error || !data) return <PageState error={error} retry={reload} />;
  const { rows, page, pages } = data;

  /** At both ends the button stays in reach of the keyboard, but leads nowhere. */
  function turnTo(next: number) {
    if (next < 1 || next > pages) return;
    openPage(next);
    top.current?.scrollIntoView();
  }
  return (
    <div className="paged-list" ref={top}>
      {children(rows)}
      {rows.length === 0 && <ListMotion>{empty}</ListMotion>}
      {pages > 1 && <nav className="pagination" aria-label={`Halaman ${label}`}>
        <button className="button button--outline" type="button" aria-disabled={page === 1} onClick={() => turnTo(page - 1)}>Sebelumnya</button>
        <p role="status">Halaman {page} dari {pages}</p>
        <button className="button button--outline" type="button" aria-disabled={page === pages} onClick={() => turnTo(page + 1)}>Berikutnya</button>
      </nav>}
    </div>
  );
}
