import { useId, useMemo, useState, type SubmitEvent } from "react";
import { Link } from "react-router-dom";
import { draftTrays, recommendAlternative, type TraySelection } from "../../../../shared/planning";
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
import { assessPlan, currentSelection, planBasis, recommendedTrays, startPlan, type PlanChoices } from "./plan-draft";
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
  const { fulfilled, expectedDemand, pendingTrays, usedTrays, capacityExceeded, hasShortage } = summary;
  const served = `${formatNumber(fulfilled)} dari ${formatNumber(expectedDemand)} roti`;
  // Bread that cannot be baked serves nobody, so an impossible plan does not call its demand met.
  const obstacle = capacityExceeded ? "Loyangnya melebihi kapasitas oven" : hasShortage && "Rencana ini belum bisa dibuat semua";
  return (
    <div className={`notice${capacityExceeded ? " notice--error" : ""}`} role="status">
      <h2>{obstacle || `Terpenuhi ${served}`}</h2>
      {obstacle && <p>Jika semuanya bisa dibuat, permintaan terpenuhi {served}.</p>}
      <p>{formatNumber(pendingTrays)} loyang akan dibuat · {formatNumber(usedTrays)} telah dipakai</p>
      {trayCapacity !== null && <>
        <p>Oven terpakai {formatNumber(usedTrays + pendingTrays)} dari {formatNumber(trayCapacity)} loyang</p>
        <ProgressBar label="Pemakaian kapasitas oven" value={usedTrays + pendingTrays} max={trayCapacity} />
      </>}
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
      <label className="check-field">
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
    <div className="page-actions operation-footer">
      <Link className="button button--outline" to="/persediaan" onClick={onInventoryVisit}>Perbarui stok bahan</Link>
      <Link className="button button--outline" to="/produksi">Buka konfirmasi produksi</Link>
      <SubmitButton sending={sending} disabled={disabled}>Simpan draf</SubmitButton>
    </div>
  );
}

/** Choices that outlive this page until they are saved. Someone who tops up materials comes back to the same plan. */
export type PendingPlan = { pending: PlanChoices | null; keepPending: (plan: PlanChoices | null) => void };

/** Stays busy until the reloaded day arrives, because choices made between a save and that reload would belong to neither plan. */
function usePlanSave(day: ProductionDay, refresh: () => void, onSaved: () => void) {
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
    // A refusal means that the day changed elsewhere. The new day keeps every choice that is still possible.
    if (!await save("production-draft", payload)) return refresh();
    setSavedDay(day);
    if (summary.hasShortage) showToast("warning", "Draf tersimpan. Periksa stok dan resep sebelum produksi.");
    else showToast("success", "Draf produksi tersimpan. Stok bahan belum berkurang.");
    onSaved();
    refresh();
  }

  return { savePlan, busy };
}

export function PlanEditor({ day, productCode, pending, keepPending, refresh }: PendingPlan & {
  day: ProductionDay; productCode: string | null; refresh: () => void;
}) {
  const [draft, setDraft] = useState(() => startPlan(day, productCode, pending));
  const { activeCode, acknowledgedWarning } = draft;
  const selection = currentSelection(day, draft);
  const { savePlan, busy } = usePlanSave(day, refresh, () => keepPending(null));
  const product = day.products.find(({ code }) => code === activeCode) ?? day.products[0];
  const plan = assessPlan(day, selection, acknowledgedWarning);
  const recommendation = useMemo(() => recommendAlternative(day), [day]);
  const { summary, warning } = plan;

  function change(next: typeof draft) {
    setDraft(next);
    keepPending(next);
  }

  function update(trays: TraySelection) {
    change({ ...draft, selection: trays, basis: planBasis(day), acknowledgedWarning: null, emptied: false });
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    void savePlan(plan);
  }

  return (
    <form className="operation-flow" onSubmit={submit} aria-busy={busy}>
      <div className="two-column-layout">
        <PlanProducts day={day} selection={selection} activeCode={product.code}
          choose={(code) => change({ ...draft, activeCode: code, emptied: false })} />
        <BatchChoices key={product.code} product={product} recommended={recommendedTrays(recommendation, product)}
          trays={selection[product.code] ?? draftTrays(product)} emptied={draft.emptied} busy={busy}
          choose={(trays) => update({ ...selection, [product.code]: trays })} clear={() => setDraft({ ...draft, emptied: true })} />
      </div>
      <PlanStatus summary={summary} trayCapacity={day.trayCapacity} />
      <div className="two-column-layout">
        <PlanMaterials summary={summary} />
        {plan.needsAlternative && <PlanAlternative day={day} alternative={recommendation} selected={selection} apply={update} />}
      </div>
      {warning && !summary.capacityExceeded && <ShortageAcknowledgement checked={plan.payload.acknowledgeShortage} disabled={busy}
        change={(acknowledged) => setDraft({ ...draft, acknowledgedWarning: acknowledged ? warning : null })} />}
      <PlanActions sending={busy} disabled={!plan.canSave} onInventoryVisit={() => keepPending(draft)} />
    </form>
  );
}
