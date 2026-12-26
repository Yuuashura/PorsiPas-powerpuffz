import { useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  batchChoices, canEditPlan, draftTrays, maxDraftTrays, productionNeed, recommendAlternative, summarizePlan,
  type TraySelection,
} from "../../../../shared/planning";
import type { ProductionDay, ProductionProduct } from "../../../../shared/production";
import { useConfirmAction } from "../../../components/action-confirmation";
import { PageState } from "../../../components/page-state";
import { ProductPicker } from "../../../components/product-picker";
import { useApiData } from "../../../lib/api";
import { formatNumber } from "../../../lib/format";
import { useMaterialStockRefresh } from "../../../lib/material-stock-change";
import { useOperationWrite } from "../operations/use-operation-day";
import { PlanAlternative, PlanMaterials } from "./plan-materials";

function ProductChoices({ product, trays, disabled, choose }: {
  product: ProductionProduct; trays: number; disabled: boolean; choose: (trays: number) => void;
}) {
  const need = productionNeed(product);
  const options = batchChoices(product);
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
          <fieldset disabled={disabled}>
            <legend className="sr-only">Jumlah loyang tambahan</legend>
            {options.map((option) => (
              <label className="batch-option" key={option.trays}>
                <input type="radio" name="batch-quantity" checked={trays === option.trays}
                  disabled={option.trays > maxDraftTrays(product)} onChange={() => choose(option.trays)}
                  aria-label={`${formatNumber(option.trays)} loyang`} />
                <span>
                  <strong>{formatNumber(option.trays)} loyang</strong>
                  <small>{formatNumber(option.produced)} dibuat · {formatNumber(option.available)} roti tersedia</small>
                  <span className={`stock-badge stock-badge--${option.shortage || option.surplus ? "empty" : "ready"}`}>
                    {option.shortage ? `Kurang ${formatNumber(option.shortage)} roti`
                      : option.surplus ? `Surplus ${formatNumber(option.surplus)} roti` : "Permintaan tercukupi"}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
          {product.plan?.closed && <p className="muted">Rencana produk ini sudah ditutup.</p>}
          {!disabled && !options.some((option) => option.trays === trays) && (
            <p className="notice">Dipilih {formatNumber(trays)} loyang dari rencana tersimpan atau alternatif.</p>
          )}
        </>
      )}
    </section>
  );
}

function PlanProducts({ day, selection, activeCode, choose }: {
  day: ProductionDay; selection: TraySelection; activeCode: string; choose: (code: string) => void;
}) {
  return (
    <section className="panel" aria-labelledby="plan-products-title">
      <h2 id="plan-products-title">Produk yang direncanakan</h2>
      <table className="operation-table plan-product-table" aria-labelledby="plan-products-title">
        <thead><tr><th scope="col">Produk</th><th scope="col">Perkiraan</th><th scope="col">Stok</th><th scope="col">Loyang tambahan</th></tr></thead>
        <tbody>
          {day.products.map((product) => (
            <tr key={product.code}>
              <th scope="row"><ProductPicker product={product} selected={activeCode === product.code} onSelect={choose} /></th>
              <td>{product.forecastUnits === null ? "—" : formatNumber(product.forecastUnits)}</td>
              <td>{formatNumber(product.availableUnits)}</td>
              <td>{product.plan?.closed ? "Ditutup" : formatNumber(selection[product.code] ?? draftTrays(product))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function startSelection(day: ProductionDay) {
  return Object.fromEntries(day.products.filter(canEditPlan).map((product) => [
    product.code, product.plan ? draftTrays(product) : Math.min(maxDraftTrays(product), batchChoices(product)[0]?.trays ?? 0),
  ]));
}

export type PendingPlan = { businessDate: string; activeCode: string; selection: TraySelection };

function PlanEditor({ day, productCode, pending, onInventoryVisit, clearPending, refresh }: {
  day: ProductionDay; productCode: string | null; pending: PendingPlan | null;
  onInventoryVisit: (plan: PendingPlan) => void; clearPending: () => void; refresh: () => void;
}) {
  const [activeCode, setActiveCode] = useState(productCode ?? pending?.activeCode ?? day.products[0].code);
  const [selection, setSelection] = useState<TraySelection>(() => ({ ...startSelection(day), ...pending?.selection }));
  const [message, setMessage] = useState("");
  const [acknowledgedWarning, setAcknowledgedWarning] = useState<string | null>(null);
  const { save, sending, error } = useOperationWrite(day.businessDate);
  const confirm = useConfirmAction();
  const product = day.products.find(({ code }) => code === activeCode) ?? day.products[0];
  const editable = day.products.filter(canEditPlan);
  const summary = summarizePlan(day, selection);
  const shortages = summary.materials.filter(({ shortageGrams }) => shortageGrams > 0);
  const shortage = summary.missingRecipe.length > 0 || shortages.length > 0;
  const warning = shortage ? JSON.stringify([summary.missingRecipe, shortages]) : null;
  const acknowledge = warning !== null && warning === acknowledgedWarning;
  const requiresAlternative = shortage || summary.capacityExceeded;
  const alternative = useMemo(() => requiresAlternative ? recommendAlternative(day) : null, [day, requiresAlternative]);
  const ready = !sending && !day.closed && editable.length > 0 && !summary.capacityExceeded
    && (!shortage || acknowledge);

  function update(trays: TraySelection) {
    setSelection(trays);
    setMessage("");
    setAcknowledgedWarning(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready) return;
    const selections = editable.map((item) => ({
      productCode: item.code, trays: selection[item.code] ?? draftTrays(item),
      previousTrays: item.plan?.plannedTrays ?? null, usedTrays: item.plan?.usedTrays ?? 0,
    }));
    const changesSavedPlan = selections.some(({ previousTrays, usedTrays, trays }) =>
      previousTrays !== null && previousTrays !== usedTrays + trays);
    if (changesSavedPlan && !await confirm({
      title: "Perbarui draf produksi?",
      description: `Draf akan memakai ${formatNumber(summary.pendingTrays)} loyang tambahan sesuai pilihan terbaru.`,
      confirmLabel: "Perbarui draf",
    })) return;
    if (await save("production-draft", { selections, acknowledgeShortage: acknowledge })) {
      clearPending();
      setMessage(shortage ? "Draf tersimpan dengan peringatan bahan." : "Draf produksi tersimpan.");
      refresh();
    }
  }

  if (day.closed) return <div className="state-panel"><h2>Hari sudah ditutup</h2><Link className="button button--outline" to="/tutup-hari">Buka tutup hari</Link></div>;

  return (
    <form className="operation-flow" onSubmit={submit} aria-busy={sending}>
      <div className="two-column-layout">
        <PlanProducts day={day} selection={selection} activeCode={product.code} choose={setActiveCode} />
        <ProductChoices product={product} trays={selection[product.code] ?? draftTrays(product)}
          disabled={sending || !canEditPlan(product)}
          choose={(trays) => update({ ...selection, [product.code]: trays })} />
      </div>
      <div className={`notice${summary.capacityExceeded ? " notice--error" : ""}`} role="status">
        <h2>Terpenuhi {formatNumber(summary.fulfilled)} dari {formatNumber(summary.expectedDemand)} roti</h2>
        <p>
          {formatNumber(summary.pendingTrays)} loyang tambahan · {formatNumber(summary.usedTrays)} telah dipakai
          {day.trayCapacity === null ? "" : ` · Kapasitas harian ${formatNumber(day.trayCapacity)} loyang`}
          {summary.capacityExceeded ? " · Jumlah melampaui kapasitas" : ""}
        </p>
      </div>
      <div className="two-column-layout">
        <PlanMaterials summary={summary} />
        {requiresAlternative && <PlanAlternative day={day} selected={selection} alternative={alternative}
          apply={() => { if (alternative) update(alternative.selection); }} />}
      </div>
      {shortage && (
        <label className="notice forecast-notice plan-acknowledge">
          <input type="checkbox" checked={acknowledge} disabled={sending}
            onChange={(event) => setAcknowledgedWarning(event.target.checked ? warning : null)} />
          <span>Simpan sebagai draf meski bahan belum cukup atau resep belum lengkap.</span>
        </label>
      )}
      {message && <p className="notice notice--success" role="status">{message}</p>}
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <div className="closing-footer operation-footer">
        <Link className="button button--outline" to="/persediaan" onClick={() =>
          onInventoryVisit({ businessDate: day.businessDate, activeCode: product.code, selection })}>
          Perbarui stok bahan
        </Link>
        <Link className="button button--outline" to="/produksi">Buka konfirmasi produksi</Link>
        <button type="submit" className="button button--primary" disabled={!ready}>{sending ? "Menyimpan…" : "Simpan draf"}</button>
      </div>
    </form>
  );
}

export function PlanningPage({ onSaved, pending, onInventoryVisit, clearPending }: {
  onSaved: () => void; pending: PendingPlan | null; onInventoryVisit: (plan: PendingPlan) => void; clearPending: () => void;
}) {
  const { data, error, reload } = useApiData<ProductionDay | null>("/api/production");
  useMaterialStockRefresh(reload);
  const [search] = useSearchParams();
  const productCode = search.get("produk");
  return (
    <>
      <header className="page-heading"><div><h1>Rencana produksi</h1>
        <p>Bandingkan jumlah loyang dan dampaknya terhadap pemenuhan permintaan.</p>
      </div></header>
      {error || data === undefined ? <PageState error={error} retry={reload} /> : data?.products.length ? (
        <PlanEditor key={`${data.businessDate}-${productCode}`} day={data} productCode={productCode}
          pending={pending?.businessDate === data.businessDate ? pending : null} onInventoryVisit={onInventoryVisit}
          clearPending={clearPending} refresh={() => { reload(); onSaved(); }} />
      ) : <div className="state-panel operation-editor">
        <p>Tambahkan produk roti sebelum membuat rencana.</p><Link to="/produk/tambah">Daftarkan produk</Link>
      </div>}
    </>
  );
}
