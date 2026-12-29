import { useId, useMemo, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { draftTrays, recommendAlternative, type TraySelection } from "../../../../shared/planning";
import type { ProductionDay } from "../../../../shared/production";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { FieldProblem, useFieldProblem } from "../../../components/form-field";
import { OutdatedNotice, PageState } from "../../../components/page-state";
import { ProductPicker } from "../../../components/product-picker";
import { ProgressBar } from "../../../components/progress-bar";
import { formatNumber } from "../../../lib/format";
import { useOperationWrite } from "../operations/use-operation-day";
import { useProductionDay } from "../production/use-production-day";
import { BatchChoices } from "./batch-choices";
import { assessPlan, currentSelection, planBasis, startPlan, type PlanChoices } from "./plan-draft";
import { PlanAlternative, PlanMaterials } from "./plan-materials";

function PlanProducts({ day, selection, activeCode, choose }: {
  day: ProductionDay; selection: TraySelection; activeCode: string; choose: (code: string) => void;
}) {
  return (
    <section className="panel" aria-labelledby="plan-products-title">
      <h2 id="plan-products-title">Produk yang direncanakan</h2>
      <table className="operation-table plan-product-table" aria-labelledby="plan-products-title">
        <thead><tr><th scope="col">Produk</th><th scope="col">Perkiraan</th><th scope="col">Stok</th><th scope="col">Loyang akan dibuat</th></tr></thead>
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
        {formatNumber(summary.pendingTrays)} loyang akan dibuat · {formatNumber(summary.usedTrays)} telah dipakai
        {trayCapacity === null ? "" : ` · Kapasitas harian ${formatNumber(trayCapacity)} loyang`}
        {summary.capacityExceeded ? " · Jumlah melampaui kapasitas" : ""}
      </p>
      {trayCapacity !== null && <ProgressBar label="Pemakaian kapasitas oven" value={summary.usedTrays + summary.pendingTrays} max={trayCapacity} />}
    </div>
  );
}

function ShortageAcknowledgement({ checked, disabled, change }: {
  checked: boolean; disabled: boolean; change: (acknowledged: boolean) => void;
}) {
  const problemId = useId();
  const { control, problem, refuse } = useFieldProblem<HTMLInputElement>();
  return (
    <div className="notice forecast-notice">
      <label className="plan-acknowledge">
        <input ref={control} type="checkbox" required checked={checked} disabled={disabled} onInvalid={refuse}
          aria-invalid={problem ? true : undefined} aria-describedby={problem ? problemId : undefined}
          onChange={(event) => change(event.target.checked)} />
        <span>Simpan sebagai draf meski bahan belum cukup atau resep belum lengkap.</span>
      </label>
      <FieldProblem id={problemId}>{problem}</FieldProblem>
    </div>
  );
}

function PlanEditor({ day, productCode, pending, onInventoryVisit, clearPending, refresh }: {
  day: ProductionDay; productCode: string | null; pending: PlanChoices | null;
  onInventoryVisit: (plan: PlanChoices) => void; clearPending: () => void; refresh: () => void;
}) {
  const [draft, setDraft] = useState(() => startPlan(day, productCode, pending));
  const { activeCode, acknowledgedWarning } = draft;
  const selection = currentSelection(day, draft);
  const form = useRef<HTMLFormElement>(null);
  const { save, sending } = useOperationWrite(day.businessDate);
  // Choices made between a save and the reload that follows it would belong to neither plan.
  const [savedDay, setSavedDay] = useState<ProductionDay | null>(null);
  const busy = sending || savedDay === day;
  const showToast = useToast();
  const confirm = useConfirmAction();
  const product = day.products.find(({ code }) => code === activeCode) ?? day.products[0];
  const { summary, warning, ready, needsAlternative, changes, payload } = assessPlan(day, selection, acknowledgedWarning);
  const canSave = payload.selections.length > 0 && !summary.capacityExceeded;
  const alternative = useMemo(() => needsAlternative ? recommendAlternative(day) : null, [day, needsAlternative]);

  /** An emptied number has no meaning yet, so it is filled in before another product hides it. */
  function openProduct(code: string) {
    const field = form.current?.querySelector<HTMLInputElement>(".batch-own input");
    if (field?.value !== "" || field.reportValidity()) setDraft({ ...draft, activeCode: code });
  }

  function update(trays: TraySelection) {
    setDraft({ ...draft, selection: trays, basis: planBasis(day), acknowledgedWarning: null });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || busy) return;
    if (changes.length && !await confirm({
      title: "Simpan rencana ini?", description: changes.join(" "), confirmLabel: "Simpan draf",
    })) return;
    if (await save("production-draft", payload)) {
      clearPending();
      setSavedDay(day);
      showToast(summary.hasShortage ? "warning" : "success",
        summary.hasShortage ? "Draf tersimpan. Periksa stok dan resep sebelum produksi." : "Draf produksi tersimpan.");
      refresh();
    }
  }

  return (
    <form className="operation-flow" ref={form} onSubmit={submit} aria-busy={busy}>
      <div className="two-column-layout">
        <PlanProducts day={day} selection={selection} activeCode={product.code} choose={openProduct} />
        <BatchChoices key={product.code} product={product} trays={selection[product.code] ?? draftTrays(product)}
          choice={draft.selection} busy={busy}
          choose={(trays) => update({ ...selection, [product.code]: trays })} />
      </div>
      <PlanStatus summary={summary} trayCapacity={day.trayCapacity} />
      <div className="two-column-layout">
        <PlanMaterials summary={summary} />
        {needsAlternative && <PlanAlternative day={day} selected={selection} alternative={alternative}
          apply={() => { if (alternative) update(alternative.selection); }} />}
      </div>
      {warning && <ShortageAcknowledgement checked={payload.acknowledgeShortage} disabled={busy}
        change={(acknowledged) => setDraft({ ...draft, acknowledgedWarning: acknowledged ? warning : null })} />}
      <div className="closing-footer operation-footer">
        <Link className="button button--outline" to="/persediaan" onClick={() =>
          onInventoryVisit({ ...draft, activeCode: product.code, selection, basis: planBasis(day) })}>
          Perbarui stok bahan
        </Link>
        <Link className="button button--outline" to="/produksi">Buka konfirmasi produksi</Link>
        <button type="submit" className="button button--primary" disabled={busy || !canSave}>{sending ? "Menyimpan…" : "Simpan draf"}</button>
      </div>
    </form>
  );
}

export function PlanningPage({ onSaved, pending, onInventoryVisit, clearPending }: {
  onSaved: () => void; pending: PlanChoices | null; onInventoryVisit: (plan: PlanChoices) => void; clearPending: () => void;
}) {
  const { data, error, reload } = useProductionDay();
  const [search] = useSearchParams();
  const productCode = search.get("produk");
  let content;
  if (data === undefined) {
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
        <p>Pilih atau isi jumlah loyang berdasarkan perkiraan permintaan, stok siap jual, dan bahan yang tersedia.</p>
      </div></header>
      {data !== undefined && <OutdatedNotice error={error} retry={reload} />}
      {content}
    </>
  );
}
