import type { summarizePlan } from "../../../../shared/planning";
import { formatNumber } from "../../../lib/format";
import { QuantityCell } from "../quantity-cell";

export function PlanMaterials({ summary }: { summary: ReturnType<typeof summarizePlan> }) {
  return (
    <section className="panel" aria-labelledby="planning-materials-title">
      <h2 id="planning-materials-title">Material Planner</h2>
      <p className="muted section-note">Kebutuhan bahan gabungan dari semua roti di rencana ini. Stoknya baru berkurang saat hasil produksi dikonfirmasi.</p>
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
      {summary.materials.length > 0 && <details className="chart-breakdown animated-details">
        <summary>Rincian per resep</summary>
        <dl>{summary.materials.map(({ code, name, neededGrams, uses }) => (
          <div key={code}>
            <dt>{name} {formatNumber(neededGrams)} g</dt>
            <dd className="muted">{uses.map(({ productName, grams }) => `${productName} ${formatNumber(grams)} g`).join(" + ")}</dd>
          </div>
        ))}</dl>
      </details>}
      {summary.missingRecipe.length > 0 && <p className="notice notice--error section-note">
        Resep belum tersedia untuk {summary.missingRecipe.join(", ")}.
      </p>}
      {summary.shortages.length > 0 && <p className="notice forecast-notice section-note">
        Bahan belum cukup. Tambah stoknya lewat Perbarui stok bahan, atau kurangi loyangnya.
      </p>}
      {summary.materials.length > 0 && !summary.capacityExceeded && !summary.hasShortage && (
        <p className="notice notice--success section-note" role="status">Bahan cukup untuk rencana saat ini.</p>
      )}
    </section>
  );
}
