import {
  draftTrays, type recommendAlternative, type summarizePlan,
} from "../../../../shared/planning";
import type { ProductionDay } from "../../../../shared/production";
import { formatNumber } from "../../../lib/format";

type PlanSummary = ReturnType<typeof summarizePlan>;
type Alternative = ReturnType<typeof recommendAlternative>;

export function PlanMaterials({ summary }: { summary: PlanSummary }) {
  return (
    <section className="panel" aria-labelledby="planning-materials-title">
      <h2 id="planning-materials-title">Kebutuhan bahan gabungan</h2>
      {summary.materials.length ? (
        <table className="operation-table plan-material-table" aria-labelledby="planning-materials-title">
          <thead><tr><th scope="col">Bahan</th><th scope="col">Dibutuhkan</th><th scope="col">Tersedia</th><th scope="col">Status</th></tr></thead>
          <tbody>
            {summary.materials.map(({ code, name, neededGrams, stockGrams, shortageGrams }) => (
              <tr key={code}>
                <th scope="row">{name}</th>
                <td>{formatNumber(neededGrams)} g</td><td>{formatNumber(stockGrams)} g</td>
                <td><span className={`stock-badge stock-badge--${shortageGrams ? "empty" : "ready"}`}>
                  {shortageGrams ? `Kurang ${formatNumber(shortageGrams)} g` : "Cukup"}
                </span></td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="muted section-note">Belum ada tambahan loyang yang membutuhkan bahan.</p>}
      {summary.missingRecipe.length > 0 && <p className="notice notice--error section-note">
        Resep belum tersedia untuk {summary.missingRecipe.join(", ")}.
      </p>}
      {summary.materials.length > 0 && !summary.capacityExceeded && !summary.missingRecipe.length
        && summary.materials.every(({ shortageGrams }) => shortageGrams === 0) && (
        <p className="notice notice--success section-note" role="status">Bahan cukup untuk rencana saat ini.</p>
      )}
    </section>
  );
}

export function PlanAlternative({ day, selected, alternative, apply }: {
  day: ProductionDay;
  selected: Record<string, number>;
  alternative: Alternative;
  apply: () => void;
}) {
  return (
    <section className="panel" aria-labelledby="plan-alternative-title">
      <h2 id="plan-alternative-title">Alternatif produksi</h2>
      {alternative ? (
        <>
          <p className="section-note muted">
            {alternative.complete ? "Kombinasi dengan pemenuhan permintaan tertinggi dan surplus terendah jika hasilnya seri."
              : "Kombinasi layak terbaik yang ditemukan dalam batas pencarian."}
          </p>
          <ul className="plan-alternative-list">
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
            <p>{formatNumber(alternative.summary.pendingTrays)} loyang tambahan · Surplus {formatNumber(alternative.summary.surplus)} roti</p>
          </div>
          <button type="button" className="button button--primary plan-apply" onClick={apply}>Pakai alternatif</button>
        </>
      ) : <p className="notice notice--error section-note">Rencana yang tidak bisa diubah sudah melampaui stok bahan atau kapasitas. Periksa kembali rencana tersebut.</p>}
    </section>
  );
}
