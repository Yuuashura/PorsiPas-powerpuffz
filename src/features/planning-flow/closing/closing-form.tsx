import { useState, type Dispatch, type SetStateAction, type SubmitEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { ClosingData } from "../../../../shared/closing";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { OutdatedNotice } from "../../../components/page-state";
import { SubmitButton } from "../../../components/submit-button";
import { useJsonAction } from "../../../components/use-json-action";
import { MaterialUsage } from "../material-usage";
import { AllocationTable } from "./allocation-table";
import { deriveClosingDraft, type ClosingDraft, type ClosingEdits } from "./closing-draft";
import { ClosingCounts, ClosingStatus, ClosingSummary } from "./closing-summary";
import { NextDay } from "./next-day";

const processedPath = (businessDate: string) => `/roti-kering?tanggal=${businessDate}`;

function ClosingFeedback({ loading, error, failed, retry }: { loading: boolean; error: string; failed: boolean; retry: () => void }) {
  return <>
    {loading && <p role="status">Memuat ulang data…</p>}
    <OutdatedNotice error={error} retry={retry} />
    {failed && !error && <div>
      <button className="text-action" type="button" onClick={retry}>Muat ulang data</button>
    </div>}
  </>;
}

function ClosedDayActions({ date, hasProcessed }: { date: string; hasProcessed: boolean }) {
  return (
    <div className="closing-footer">
      {hasProcessed && <Link className="button button--outline" to={processedPath(date)}>Buka olahan sisa</Link>}
      <NextDay closedDate={date} />
    </div>
  );
}

function OpenDayActions({ hasProcessed, sending, outdated }: { hasProcessed: boolean; sending: boolean; outdated: boolean }) {
  const saveLabel = hasProcessed ? "Tutup hari dan buka olahan" : "Simpan dan tutup hari";
  return (
    <div className="closing-footer">
      <Link className="button button--outline" to="/penjualan">Kembali ke penjualan</Link>
      <SubmitButton sending={sending} disabled={outdated}>{saveLabel}</SubmitButton>
    </div>
  );
}

function AllocationPanel({ day, draft, attempted, busy, setEdits }: {
  day: ClosingData; draft: ClosingDraft; attempted: boolean; busy: boolean; setEdits: Dispatch<SetStateAction<ClosingEdits>>;
}) {
  return (
    <section className="panel" aria-labelledby="closing-allocation-title">
      <h2 id="closing-allocation-title">{day.closed ? "Hasil pemilahan" : "Pilah sisa roti"}</h2>
      <fieldset disabled={busy}>
        <legend className="sr-only">Jumlah tiap pilihan per produk</legend>
        <AllocationTable day={day} draft={draft} attempted={attempted}
          onChange={(code, choice) => setEdits((current) => ({ ...current, [code]: choice }))} />
      </fieldset>
      <ClosingStatus draft={draft} day={day} />
    </section>
  );
}

/** A closed day cannot be opened again, so this asks first. Bread set aside for processing is recorded on its own page. */
function useDayClosing(businessDate: string, reload: () => void) {
  const navigate = useNavigate();
  const confirm = useConfirmAction();
  const showToast = useToast();
  const { send, sending, failed, clearFailure } = useJsonAction();

  async function closeDay(selections: ClosingDraft["selections"]) {
    if (!await confirm({
      title: "Tutup hari ini?",
      description: "Rencana yang tersisa akan ditutup. Hasil olahan dapat dicatat setelah pengolahan selesai.",
      confirmLabel: "Konfirmasi tutup hari",
    })) return;
    const result = await send<{ processedUnits: number }>(`/api/closing/${businessDate}`, { selections });
    if (!result) return;
    if (result.processedUnits > 0) {
      showToast("success", "Hari ditutup. Sisa roti masuk antrean olahan.");
      navigate(processedPath(businessDate));
    } else {
      showToast("success", "Hari berhasil ditutup.");
      reload();
    }
  }

  return { closeDay, sending, failed, clearFailure };
}

export function ClosingForm({ day, error, loading, reload }: { day: ClosingData; error: string; loading: boolean; reload: () => void }) {
  const { closeDay, sending, failed, clearFailure } = useDayClosing(day.businessDate, reload);
  const [edits, setEdits] = useState<ClosingEdits>({});
  const [attempted, setAttempted] = useState(false);
  const draft = deriveClosingDraft(day, edits);
  const outdated = loading || error !== "";
  const hasProcessed = draft.units.processed > 0;

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sending || outdated) return;
    if (!draft.ready) {
      setAttempted(true);
      event.currentTarget.querySelector<HTMLInputElement>('input[data-incomplete="true"]')?.focus();
      return;
    }
    await closeDay(draft.selections);
  }

  return (
    <>
      <ClosingCounts items={day.items} />
      <form className="closing-form" onSubmit={submit} aria-busy={sending || loading}>
        <div className="closing-layout">
          <AllocationPanel day={day} draft={draft} attempted={attempted} busy={sending || loading} setEdits={setEdits} />
          <ClosingSummary units={draft.units} wasteCostIdr={draft.wasteCostIdr} items={day.items} />
        </div>
        <MaterialUsage items={day.materialUsage} />
        <ClosingFeedback loading={loading} error={error} failed={failed} retry={() => { clearFailure(); reload(); }} />
        {day.closed ? <ClosedDayActions date={day.businessDate} hasProcessed={hasProcessed} />
          : <OpenDayActions hasProcessed={hasProcessed} sending={sending} outdated={outdated} />}
      </form>
    </>
  );
}
