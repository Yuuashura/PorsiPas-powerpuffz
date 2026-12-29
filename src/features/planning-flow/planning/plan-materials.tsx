import type { summarizePlan } from "../../../../shared/planning";
import { formatNumber } from "../../../lib/format";
import { QuantityCell } from "../quantity-cell";

export function PlanMaterials({ summary }: { summary: ReturnType<typeof summarizePlan> }) {
  return (
    <section className="panel" aria-labelledby="planning-materials-title">
      <h2 id="planning-materials-title">Kebutuhan bahan gabungan</h2>
      {summary.materials.length ? (
        <table className="operation-table card-table" role="table" aria-labelledby="planning-materials-title">
          <thead><tr><th scope="col">Bahan</th><th scope="col">Dibutuhkan</th><th scope="col">Tersedia</th><th scope="col">Status</th></tr></thead>
          <tbody role="rowgroup">
            {summary.materials.map(({ code, name, neededGrams, stockGrams, shortageGrams }) => (
              <tr key={code} role="row">
                <th scope="row" role="rowheader">{name}</th>
                <QuantityCell label="Dibutuhkan" value={neededGrams} unit="g" />
                <QuantityCell label="Tersedia" value={stockGrams} unit="g" />
                <td role="cell">
                  <span className={`stock-badge stock-badge--${shortageGrams ? "empty" : "ready"}`}>
                    {shortageGrams ? `Kurang ${formatNumber(shortageGrams)} g` : "Cukup"}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="muted section-note">Belum ada loyang yang membutuhkan bahan.</p>}
      {summary.missingRecipe.length > 0 && <p className="notice notice--error section-note">
        Resep belum tersedia untuk {summary.missingRecipe.join(", ")}.
      </p>}
      {summary.materials.length > 0 && !summary.capacityExceeded && !summary.hasShortage && (
        <p className="notice notice--success section-note" role="status">Bahan cukup untuk rencana saat ini.</p>
      )}
    </section>
  );
}
