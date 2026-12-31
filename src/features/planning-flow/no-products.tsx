import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { StatePanel } from "../../components/page-state";

/** Every daily page needs at least one bread, so each of them leads a new shop to the same form. */
export function NoProducts({ children }: { children: ReactNode }) {
  return <StatePanel><p>{children}</p><Link to="/produk/tambah">Daftarkan produk</Link></StatePanel>;
}
