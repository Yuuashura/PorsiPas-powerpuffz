import { Link } from "react-router-dom";
import {
  batchChoices, batchOutcome, canEditPlan, maxDraftTrays, productionNeed,
} from "../../../../shared/planning";
import { MAX_PLANNED_TRAYS, type ProductionProduct } from "../../../../shared/production";
import { QuantityField } from "../../../components/quantity-field";
import { formatNumber } from "../../../lib/format";

/** `recommended` belongs to the best plan for all products together, so neither choice carries it when the oven or the materials allow less. */
type ChoiceProps = {
  product: ProductionProduct; recommended?: number; trays: number; emptied: boolean; busy: boolean;
  choose: (trays: number) => void; clear: () => void;
};

function describeOutcome(product: ProductionProduct, { shortage, surplus }: ReturnType<typeof batchOutcome>) {
  if (shortage) return `Kurang ${formatNumber(shortage)} roti`;
  if (!surplus) return "Pas dengan perkiraan";
  return productionNeed(product) ? `Surplus ${formatNumber(surplus)} roti` : `${formatNumber(surplus)} roti di atas perkiraan`;
}

function BatchResult({ product, trays }: { product: ProductionProduct; trays: number }) {
  const outcome = batchOutcome(product, trays);
  const { produced, available, shortage, surplus } = outcome;
  return (
    <>
      <small>{formatNumber(produced)} dibuat · {formatNumber(available)} roti tersedia</small>
      <span className={`stock-badge stock-badge--${shortage || surplus ? "empty" : "ready"}`}>{describeOutcome(product, outcome)}</span>
    </>
  );
}

function RoundedBatches({ product, recommended, trays, busy, choose }: Pick<ChoiceProps, "product" | "recommended" | "busy" | "choose"> & {
  trays: number | null;
}) {
  const options = batchChoices(product);
  const limit = maxDraftTrays(product);
  return (
    <>
      <fieldset disabled={busy || !canEditPlan(product)}>
        <legend className="sr-only">Pilihan jumlah loyang</legend>
        {options.map((option) => (
          <label className="batch-option" key={option.trays}>
            <input type="radio" name="batch-quantity" checked={trays === option.trays}
              disabled={option.trays > limit} onChange={() => choose(option.trays)}
              aria-label={`${formatNumber(option.trays)} loyang${option.trays === recommended ? ", rekomendasi" : ""}`} />
            <span>
              <strong>{formatNumber(option.trays)} loyang</strong>{option.trays === recommended && " · Rekomendasi"}
              <BatchResult product={product} trays={option.trays} />
            </span>
          </label>
        ))}
      </fieldset>
      {options.some((option) => option.trays > limit) && <p className="notice">
        Maksimal {formatNumber(MAX_PLANNED_TRAYS)} loyang per produk dalam sehari. Periksa jumlah roti per loyang di Produk &amp; resep.
      </p>}
    </>
  );
}

function trayHint(product: ProductionProduct, trays: number) {
  const usedTrays = product.plan?.usedTrays ?? 0;
  if (!usedTrays) return "Isi 0 jika produk ini tidak dibuat hari ini.";
  return `${formatNumber(usedTrays)} loyang sudah dicatat. Total rencana menjadi ${formatNumber(usedTrays + trays)} loyang.`;
}

/** While the number field is empty nothing is chosen, and the form refuses to save. */
function TrayChoice({ product, recommended, trays, emptied, busy, choose, clear }: ChoiceProps) {
  const rounded = batchChoices(product).some((option) => option.trays === trays);
  return (
    <>
      <RoundedBatches product={product} recommended={recommended} trays={emptied ? null : trays} busy={busy} choose={choose} />
      {canEditPlan(product) && <div className="batch-own">
        <QuantityField label="Loyang yang akan dibuat" unit="loyang" max={maxDraftTrays(product)} readOnly={busy}
          hint={trayHint(product, trays)} value={emptied ? "" : trays} onFocus={(event) => event.target.select()}
          onChange={({ target }) => target.value === "" ? clear() : choose(Number(target.value))} />
        {!emptied && !rounded && <BatchResult product={product} trays={trays} />}
      </div>}
    </>
  );
}

/** Whether more buyers wait than the forecast expected, and the chosen trays do not cover them either. */
function hasWaitingBuyers(product: ProductionProduct, trays: number) {
  const forecastCovers = (productionNeed(product) ?? 0) + product.availableUnits;
  return canEditPlan(product) && (product.unmetUnits ?? 0) > Math.max(forecastCovers, batchOutcome(product, trays).available);
}

export function BatchChoices(props: ChoiceProps) {
  const { product, recommended, trays } = props;
  const need = productionNeed(product);
  const waiting = hasWaitingBuyers(product, trays);
  return (
    <section className="panel batch-choices" aria-label={`Pilihan batch ${product.name}`}>
      <h2>{product.name}</h2>
      {need === null ? (
        <div className="notice"><p>Isi perkiraan permintaan untuk mendapatkan pilihan batch.</p>
          <Link to={`/perkiraan?produk=${encodeURIComponent(product.code)}`}>Buka perkiraan</Link>
        </div>
      ) : (
        <>
          <p className="muted">
            {formatNumber(product.forecastUnits ?? 0)} perkiraan − {formatNumber(product.soldUnits)} terjual − {formatNumber(product.availableUnits)} stok siap jual
          </p>
          {product.morningConfirmed ? <p><strong>{formatNumber(need)} roti perlu dibuat</strong> · {formatNumber(product.unitsPerTray)} roti per loyang</p>
            : <p className="notice"><Link to="/stok-pagi">Konfirmasi stok pagi</Link> sebelum memilih jumlah produksi.</p>}
          {waiting && <p className="notice forecast-notice">
            {formatNumber(product.unmetUnits ?? 0)} roti masih dicari pembeli, lebih banyak dari perkiraan. Isi sendiri loyang tambahannya, atau
            perbarui catatannya di <Link to="/penjualan">Catat penjualan</Link> kalau pembelinya sudah dilayani.
          </p>}
          <TrayChoice {...props} recommended={waiting ? undefined : recommended} />
          {product.plan?.closed && <p className="muted">Rencana produk ini sudah ditutup.</p>}
        </>
      )}
    </section>
  );
}
