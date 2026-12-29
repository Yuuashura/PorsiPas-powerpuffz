import { movementKinds, purchaseCostIdr, type StockMovement } from "../../../shared/inventory";
import { ListFilter, useListFilter } from "../../components/list-filter";
import { ListMotion } from "../../components/list-motion";
import { PagedList } from "../../components/paged-list";
import { formatLocalTime, formatMoney, formatNumber } from "../../lib/format";
import { usePages } from "../../lib/use-pages";

const labels = Object.fromEntries(movementKinds.map(({ kind, label }) => [kind, label]));

export function useMovementHistory() {
  const filter = useListFilter("mutasi", movementKinds);
  return { filter, list: usePages<StockMovement>("/api/inventory/movements", { kind: filter.shown }) };
}

function MovementEntry({ movement, timezone }: { movement: StockMovement; timezone: string }) {
  const { materialName, kind, recordedAt, beforeGrams, afterGrams, costPerKgIdr, note } = movement;
  const change = afterGrams - beforeGrams;
  return (
    <li>
      <div className="movement__change"><strong>{materialName}</strong><strong>{change > 0 ? "+" : "−"}{formatNumber(Math.abs(change))} g</strong></div>
      <p>{labels[kind]} · <time dateTime={recordedAt}>{formatLocalTime(recordedAt, timezone, true)}</time></p>
      {costPerKgIdr !== null && <p className="movement__price">{formatMoney(costPerKgIdr)} per kg, total {formatMoney(purchaseCostIdr(change, costPerKgIdr))}</p>}
      {note && <p>{note}</p>}
      <p>Stok {formatNumber(beforeGrams)} menjadi {formatNumber(afterGrams)} g</p>
    </li>
  );
}

export function MovementHistory({ history: { filter, list }, timezone }: { history: ReturnType<typeof useMovementHistory>; timezone: string }) {
  return (
    <section className="panel movement-history" aria-labelledby="stock-history-title">
      <h2 id="stock-history-title">Riwayat mutasi bahan</h2>
      <ListFilter label="Jenis mutasi" filter={filter} />
      <PagedList list={list} label="riwayat mutasi bahan"
        empty={<p className="muted section-note">{filter.shown ? "Belum ada mutasi untuk pilihan ini." : "Belum ada mutasi bahan."}</p>}>
        {(movements) => <ul className="stock-history">
          {movements.map((movement) => <ListMotion key={movement.id}><MovementEntry movement={movement} timezone={timezone} /></ListMotion>)}
        </ul>}
      </PagedList>
    </section>
  );
}
