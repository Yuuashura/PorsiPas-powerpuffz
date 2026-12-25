import type { ClosingData } from "../../../shared/closing";
import { formatNumber } from "../../lib/format";

export function MaterialUsage({ items }: { items: ClosingData["materialUsage"] }) {
  return (
    <section className="panel operation-editor">
      <h2>Pemakaian bahan aktual</h2>
      {items.length ? <ul className="stock-history">{items.map(({ code, name, grams }) =>
        <li key={code}><strong>{name}</strong><span>{formatNumber(grams)} g</span></li>)}</ul>
        : <p className="muted">Belum ada pemakaian bahan dari tahap produksi.</p>}
    </section>
  );
}
