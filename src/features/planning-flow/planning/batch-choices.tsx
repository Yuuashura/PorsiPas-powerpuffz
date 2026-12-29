import { useState } from "react";
import { Link } from "react-router-dom";
import {
  batchChoices, batchOutcome, canEditPlan, maxDraftTrays, productionNeed, type TraySelection,
} from "../../../../shared/planning";
import { MAX_PLANNED_TRAYS, type ProductionProduct } from "../../../../shared/production";
import { QuantityField } from "../../../components/quantity-field";
import { formatNumber } from "../../../lib/format";

type ChoiceProps = {
  product: ProductionProduct; trays: number; choice: TraySelection; busy: boolean; choose: (trays: number) => void;
};

function describeOutcome(product: ProductionProduct, { shortage, surplus }: ReturnType<typeof batchOutcome>) {
  if (shortage) return `Kurang ${formatNumber(shortage)} roti`;
  if (!surplus) return "Permintaan tercukupi";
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

function RoundedBatches({ product, trays, busy, choose }: {
  product: ProductionProduct; trays: number | null; busy: boolean; choose: (trays: number) => void;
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
              aria-label={`${formatNumber(option.trays)} loyang`} />
            <span>
              <strong>{formatNumber(option.trays)} loyang</strong>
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

function TrayChoice({ product, trays, choice, busy, choose }: ChoiceProps) {
  // Remembers the choice that was cleared, so an empty field is refused until a new choice is made here or by the alternative.
  const [clearedChoice, setClearedChoice] = useState<TraySelection | null>(null);
  const cleared = clearedChoice === choice;
  const rounded = batchChoices(product).some((option) => option.trays === trays);

  function decide(count: number) {
    setClearedChoice(null);
    choose(count);
  }

  return (
    <>
      <RoundedBatches product={product} trays={cleared ? null : trays} busy={busy} choose={decide} />
      {canEditPlan(product) && <div className="batch-own">
        <QuantityField label="Loyang yang akan dibuat" name="own-trays" unit="loyang" max={maxDraftTrays(product)} readOnly={busy}
          hint={trayHint(product, trays)} value={cleared ? "" : trays} onFocus={(event) => event.target.select()}
          onChange={({ target }) => target.value === "" ? setClearedChoice(choice) : decide(Number(target.value))} />
        {!cleared && !rounded && <BatchResult product={product} trays={trays} />}
      </div>}
    </>
  );
}

export function BatchChoices(props: ChoiceProps) {
  const { product } = props;
  const need = productionNeed(product);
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
            {formatNumber(product.forecastUnits ?? 0)} perkiraan · {formatNumber(product.soldUnits)} terjual · {formatNumber(product.availableUnits)} stok
          </p>
          {product.morningConfirmed ? <p><strong>{formatNumber(need)} roti perlu dibuat</strong></p>
            : <p className="notice"><Link to="/stok-pagi">Konfirmasi stok pagi</Link> sebelum memilih jumlah produksi.</p>}
          <TrayChoice {...props} />
          {product.plan?.closed && <p className="muted">Rencana produk ini sudah ditutup.</p>}
        </>
      )}
    </section>
  );
}
