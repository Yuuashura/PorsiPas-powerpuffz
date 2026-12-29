import { useId, useRef, useState, type SubmitEvent } from "react";
import { Link } from "react-router-dom";
import { draftTrays, type TraySelection } from "../../../../shared/planning";
import type { ProductionDay } from "../../../../shared/production";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { FieldProblem, useFieldProblem } from "../../../components/form-field";
import { productRow, SelectionTable } from "../../../components/selection-table";
import { ProgressBar } from "../../../components/progress-bar";
import { SubmitButton } from "../../../components/submit-button";
import { formatNumber } from "../../../lib/format";
import { useOperationWrite } from "../operations/use-operation-day";
import { BatchChoices } from "./batch-choices";
import { PlanAlternative } from "./plan-alternative";
import { assessPlan, currentSelection, planBasis, startPlan, type PlanChoices } from "./plan-draft";
import { PlanMaterials } from "./plan-materials";

function PlanProducts({ day, selection, activeCode, choose }: {
  day: ProductionDay; selection: TraySelection; activeCode: string; choose: (code: string) => void;
}) {
  return (
    <section className="panel" aria-labelledby="plan-products-title">
      <h2 id="plan-products-title">Produk yang direncanakan</h2>
      <SelectionTable titleId="plan-products-title" columns={["Perkiraan", "Stok", "Loyang"]} selected={activeCode} onSelect={choose}
        rows={day.products.map((product) => productRow(product, [
          product.forecastUnits === null ? "Belum ada" : formatNumber(product.forecastUnits),
          formatNumber(product.availableUnits),
          product.plan?.closed ? "Ditutup" : formatNumber(selection[product.code] ?? draftTrays(product)),
        ]))} />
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
  const { control, problem, recheck, refuse } = useFieldProblem<HTMLInputElement>();
  return (
    <div className="notice forecast-notice">
      <label className="plan-acknowledge">
        <input ref={control} type="checkbox" required checked={checked} disabled={disabled} onInvalid={refuse}
          aria-invalid={problem ? true : undefined} aria-describedby={problem ? problemId : undefined}
          onChange={(event) => { change(event.target.checked); recheck(); }} />
        <span>Simpan sebagai draf meski bahan belum cukup atau resep belum lengkap.</span>
      </label>
      <FieldProblem id={problemId}>{problem}</FieldProblem>
    </div>
  );
}

function PlanActions({ sending, disabled, onInventoryVisit }: { sending: boolean; disabled: boolean; onInventoryVisit: () => void }) {
  return (
    <div className="closing-footer operation-footer">
      <Link className="button button--outline" to="/persediaan" onClick={onInventoryVisit}>Perbarui stok bahan</Link>
      <Link className="button button--outline" to="/produksi">Buka konfirmasi produksi</Link>
      <SubmitButton sending={sending} disabled={disabled}>Simpan draf</SubmitButton>
    </div>
  );
}

/** Choices that outlive this page. Someone who tops up materials comes back to the same plan. */
export type PendingPlan = { pending: PlanChoices | null; onInventoryVisit: (plan: PlanChoices) => void; clearPending: () => void };

/** Stays busy until the reloaded day arrives, because choices made between a save and that reload would belong to neither plan. */
function usePlanSave(day: ProductionDay, onSaved: () => void) {
  const { save, sending } = useOperationWrite(day.businessDate);
  const [savedDay, setSavedDay] = useState<ProductionDay | null>(null);
  const showToast = useToast();
  const confirm = useConfirmAction();
  const busy = sending || savedDay === day;

  async function savePlan({ ready, changes, payload, summary }: ReturnType<typeof assessPlan>) {
    if (!ready || busy) return;
    if (changes.length && !await confirm({
      title: "Simpan rencana ini?", description: changes.join(" "), confirmLabel: "Simpan draf",
    })) return;
    if (!await save("production-draft", payload)) return;
    setSavedDay(day);
    if (summary.hasShortage) showToast("warning", "Draf tersimpan. Periksa stok dan resep sebelum produksi.");
    else showToast("success", "Draf produksi tersimpan.");
    onSaved();
  }

  return { savePlan, sending, busy };
}

export function PlanEditor({ day, productCode, pending, onInventoryVisit, clearPending, refresh }: PendingPlan & {
  day: ProductionDay; productCode: string | null; refresh: () => void;
}) {
  const [draft, setDraft] = useState(() => startPlan(day, productCode, pending));
  const { activeCode, acknowledgedWarning } = draft;
  const selection = currentSelection(day, draft);
  const form = useRef<HTMLFormElement>(null);
  const { savePlan, sending, busy } = usePlanSave(day, () => { clearPending(); refresh(); });
  const product = day.products.find(({ code }) => code === activeCode) ?? day.products[0];
  const plan = assessPlan(day, selection, acknowledgedWarning);
  const { summary, warning } = plan;

  /** An emptied number has no meaning yet, so it is filled in before another product hides it. */
  function openProduct(code: string) {
    const field = form.current?.elements.namedItem("own-trays");
    const emptied = field instanceof HTMLInputElement && field.value === "";
    if (!emptied || field.reportValidity()) setDraft({ ...draft, activeCode: code });
  }

  function update(trays: TraySelection) {
    setDraft({ ...draft, selection: trays, basis: planBasis(day), acknowledgedWarning: null });
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    void savePlan(plan);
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
        {plan.needsAlternative && <PlanAlternative day={day} selected={selection} apply={update} />}
      </div>
      {warning && <ShortageAcknowledgement checked={plan.payload.acknowledgeShortage} disabled={busy}
        change={(acknowledged) => setDraft({ ...draft, acknowledgedWarning: acknowledged ? warning : null })} />}
      <PlanActions sending={sending} disabled={busy || !plan.canSave}
        onInventoryVisit={() => onInventoryVisit({ ...draft, activeCode: product.code, selection, basis: planBasis(day) })} />
    </form>
  );
}
