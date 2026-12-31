import { useMemo } from "react";
import { draftTrays, recommendAlternative, type TraySelection } from "../../../../shared/planning";
import type { ProductionDay } from "../../../../shared/production";
import { formatNumber } from "../../../lib/format";

/** The best plan that fits the oven and the materials, for a plan that does not. */
export function PlanAlternative({ day, selected, apply }: {
  day: ProductionDay; selected: TraySelection; apply: (selection: TraySelection) => void;
}) {
  const alternative = useMemo(() => recommendAlternative(day), [day]);
  return (
    <section className="panel form-stack" aria-labelledby="plan-alternative-title">
      <h2 id="plan-alternative-title">Alternatif produksi</h2>
      {alternative ? (
        <>
          <p className="section-note muted">
            {alternative.complete ? "Kombinasi dengan pemenuhan permintaan tertinggi dan surplus terendah jika hasilnya seri."
              : "Kombinasi layak terbaik yang ditemukan dalam batas pencarian."}
          </p>
          <ul className="stock-history">
            {day.products.filter(({ code }) => Object.hasOwn(alternative.selection, code)).map((item) => {
              const previous = selected[item.code] ?? draftTrays(item);
              const trays = alternative.selection[item.code];
              return <li key={item.code}><strong>{item.name}</strong>
                <span>{previous === trays ? `${formatNumber(trays)} loyang` : `${formatNumber(previous)} → ${formatNumber(trays)} loyang`}</span>
              </li>;
            })}
          </ul>
          <div className="notice notice--success">
            <h3>Terpenuhi {formatNumber(alternative.summary.fulfilled)} dari {formatNumber(alternative.summary.expectedDemand)} roti</h3>
            <p>{formatNumber(alternative.summary.pendingTrays)} loyang akan dibuat · Surplus {formatNumber(alternative.summary.surplus)} roti</p>
          </div>
          <button type="button" className="button button--primary" onClick={() => apply(alternative.selection)}>Pakai alternatif</button>
        </>
      ) : <p className="notice notice--error section-note">Rencana yang tidak bisa diubah sudah melampaui stok bahan atau kapasitas. Periksa kembali rencana tersebut.</p>}
    </section>
  );
}
