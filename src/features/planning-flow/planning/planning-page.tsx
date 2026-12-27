import { useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  batchChoices, canEditPlan, draftTrays, maxDraftTrays, productionNeed, recommendAlternative,
  type TraySelection,
} from "../../../../shared/planning";
import type { ProductionDay, ProductionProduct } from "../../../../shared/production";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { PageState } from "../../../components/page-state";
import { ProductPicker } from "../../../components/product-picker";
import { formatNumber } from "../../../lib/format";
import { useOperationWrite } from "../operations/use-operation-day";
import { useProductionDay } from "../production/use-production-day";
import { assessPlan, startPlan, type PendingPlan } from "./plan-draft";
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

function PlanStatus({ summary, trayCapacity }: {
  summary: ReturnType<typeof assessPlan>["summary"]; trayCapacity: number | null;
}) {
  return (
    <div className={`notice${summary.capacityExceeded ? " notice--error" : ""}`} role="status">
      <h2>Terpenuhi {formatNumber(summary.fulfilled)} dari {formatNumber(summary.expectedDemand)} roti</h2>
      <p>
        {formatNumber(summary.pendingTrays)} loyang tambahan · {formatNumber(summary.usedTrays)} telah dipakai
        {trayCapacity === null ? "" : ` · Kapasitas harian ${formatNumber(trayCapacity)} loyang`}
        {summary.capacityExceeded ? " · Jumlah melampaui kapasitas" : ""}
      </p>
    </div>
  );
}

function PlanEditor({ day, productCode, pending, onInventoryVisit, clearPending, refresh }: {
  day: ProductionDay; productCode: string | null; pending: PendingPlan | null;
  onInventoryVisit: (plan: PendingPlan) => void; clearPending: () => void; refresh: () => void;
}) {
  const [draft, setDraft] = useState(() => startPlan(day, productCode, pending));
  const { activeCode, selection, acknowledgedWarning } = draft;
  const { save, sending } = useOperationWrite(day.businessDate);
  const showToast = useToast();
  const confirm = useConfirmAction();
  const product = day.products.find(({ code }) => code === activeCode) ?? day.products[0];
  const { summary, warning, ready, changesSavedPlan, payload } = assessPlan(day, selection, acknowledgedWarning);
  const requiresAlternative = summary.hasShortage || summary.capacityExceeded;
  const alternative = useMemo(() => requiresAlternative ? recommendAlternative(day) : null, [day, requiresAlternative]);
  function update(trays: TraySelection) {
    setDraft({ ...draft, selection: trays, acknowledgedWarning: null });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || sending) return;
    if (changesSavedPlan && !await confirm({
      title: "Perbarui draf produksi?",
      description: `Draf akan memakai ${formatNumber(summary.pendingTrays)} loyang tambahan sesuai pilihan terbaru.`,
      confirmLabel: "Perbarui draf",
    })) return;
    if (await save("production-draft", payload)) {
      clearPending();
      showToast(summary.hasShortage ? "warning" : "success",
        summary.hasShortage ? "Draf tersimpan. Periksa stok dan resep sebelum produksi." : "Draf produksi tersimpan.");
      refresh();
    }
  }

  return (
    <form className="operation-flow" onSubmit={submit} aria-busy={sending}>
      <div className="two-column-layout">
        <PlanProducts day={day} selection={selection} activeCode={product.code} choose={code => setDraft({ ...draft, activeCode: code })} />
        <ProductChoices product={product} trays={selection[product.code] ?? draftTrays(product)}
          disabled={sending || !canEditPlan(product)}
          choose={(trays) => update({ ...selection, [product.code]: trays })} />
      </div>
      <PlanStatus summary={summary} trayCapacity={day.trayCapacity} />
      <div className="two-column-layout">
        <PlanMaterials summary={summary} />
        {requiresAlternative && <PlanAlternative day={day} selected={selection} alternative={alternative}
          apply={() => { if (alternative) update(alternative.selection); }} />}
      </div>
      {warning && (
        <label className="notice forecast-notice plan-acknowledge">
          <input type="checkbox" checked={payload.acknowledgeShortage} disabled={sending}
            onChange={(event) => setDraft({ ...draft, acknowledgedWarning: event.target.checked ? warning : null })} />
          <span>Simpan sebagai draf meski bahan belum cukup atau resep belum lengkap.</span>
        </label>
      )}
      <div className="closing-footer operation-footer">
        <Link className="button button--outline" to="/persediaan" onClick={() =>
          onInventoryVisit({ businessDate: day.businessDate, activeCode: product.code, selection })}>
          Perbarui stok bahan
        </Link>
        <Link className="button button--outline" to="/produksi">Buka konfirmasi produksi</Link>
        <button type="submit" className="button button--primary" disabled={sending || !ready}>{sending ? "Menyimpan…" : "Simpan draf"}</button>
      </div>
    </form>
  );
}

export function PlanningPage({ onSaved, pending, onInventoryVisit, clearPending }: {
  onSaved: () => void; pending: PendingPlan | null; onInventoryVisit: (plan: PendingPlan) => void; clearPending: () => void;
}) {
  const { data, error, reload } = useProductionDay();
  const [search] = useSearchParams();
  const productCode = search.get("produk");
  let content;
  if (error || data === undefined) {
    content = <PageState error={error} retry={reload} />;
  } else if (!data?.products.length) {
    content = <div className="state-panel operation-editor">
      <p>Tambahkan produk roti sebelum membuat rencana.</p><Link to="/produk/tambah">Daftarkan produk</Link>
    </div>;
  } else if (data.closed) {
    content = <div className="state-panel">
      <h2>Hari sudah ditutup</h2><Link className="button button--outline" to="/tutup-hari">Buka tutup hari</Link>
    </div>;
  } else {
    content = <PlanEditor key={`${data.businessDate}-${productCode}`} day={data} productCode={productCode}
      pending={pending} onInventoryVisit={onInventoryVisit} clearPending={clearPending}
      refresh={() => { reload(); onSaved(); }} />;
  }
  return (
    <>
      <header className="page-heading"><div><h1>Rencana produksi hari ini</h1>
        <p>Pilih jumlah loyang tambahan berdasarkan perkiraan permintaan, stok siap jual, dan bahan yang tersedia.</p>
      </div></header>
      {content}
    </>
  );
}
