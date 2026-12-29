import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { allocatedUnits, closingActions, totalMorningWaste, type Allocation, type ClosingData, type ClosingItem } from "../../../../shared/closing";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { PageHeading } from "../../../components/page-heading";
import { PageState } from "../../../components/page-state";
import { useApiData } from "../../../lib/api";
import { formatMoney, formatNumber } from "../../../lib/format";
import { useJsonAction } from "../../../lib/use-json-action";
import { useOperationWrite } from "../operations/use-operation-day";
import { MaterialUsage } from "../material-usage";
import { AllocationTable } from "./allocation-table";
import { deriveClosingDraft, type ClosingDraft, type ClosingEdits } from "./closing-draft";

const dailyCounts = [
  { key: "morningUnits", label: "Stok pagi", detail: "layak jual" },
  { key: "producedUnits", label: "Produksi aktual", detail: "selesai dibuat" },
  { key: "soldUnits", label: "Terjual", detail: "selama hari ini" },
  { key: "remainingUnits", label: "Sisa tercatat", detail: "setelah penjualan" },
] as const;

function DailyCounts({ items }: { items: ClosingItem[] }) {
  return (
    <dl className="panel closing-counts" aria-label="Ringkasan hari operasional">
      {dailyCounts.map(({ key, label, detail }) => (
        <div key={key}>
          <dt>{label}</dt>
          <dd>{formatNumber(items.reduce((total, item) => total + item[key], 0))} roti</dd>
          <dd className="muted">{detail}</dd>
        </div>
      ))}
    </dl>
  );
}

function ClosingSummary({ units, wasteCostIdr, items }: { units: Allocation; wasteCostIdr: number | null; items: ClosingItem[] }) {
  const morningWaste = totalMorningWaste(items);
  return (
    <aside className="panel closing-summary" aria-labelledby="closing-summary-title">
      <h2 id="closing-summary-title">Sisa hari ini</h2>
      <dl>
        {closingActions.map(({ key, summary }) => (
          <div key={key} data-action={key}><dt>{summary}</dt><dd>{formatNumber(units[key])} roti</dd></div>
        ))}
      </dl>
      <p className="muted">Biaya bahan yang terbuang</p>
      <strong>{wasteCostIdr === null ? "Biaya belum lengkap" : formatMoney(wasteCostIdr)}</strong>
      <p className="muted">{formatNumber(units.discarded)} roti dicatat sebagai dibuang.</p>
      {morningWaste.units > 0 && <p className="muted">
        {formatNumber(morningWaste.units)} roti tidak layak jual saat pagi sudah tercatat terpisah.
      </p>}
      {units.processed > 0 && <p className="muted">Catat hasil sesuai satuan produk setelah pengolahan selesai.</p>}
    </aside>
  );
}

function ClosingStatus({ draft, day }: { draft: ClosingDraft; day: ClosingData }) {
  const { incompleteCount, units, remainingUnits } = draft;
  if (incompleteCount > 0) {
    return (
      <div className="notice" role="status">
        <h3>Periksa kembali {formatNumber(incompleteCount)} produk</h3>
        <p>Jumlah pilihan {formatNumber(allocatedUnits(units))} roti. Sisa tercatat {formatNumber(remainingUnits)} roti.</p>
        {units.processed > 0 && !day.targets.length && <Link to="/produk/tambah">Daftarkan produk olahan</Link>}
      </div>
    );
  }

  return (
    <div className="notice notice--success" role="status">
      <h3>{day.closed ? "Hari sudah ditutup" : "Pemilahan lengkap"}</h3>
      {units.stored > 0 && <p>Periksa kembali roti yang disimpan besok pagi.</p>}
    </div>
  );
}

function ClosingFeedback({ reloading, reloadError, failed, retry }: {
  reloading: boolean; reloadError: string; failed: boolean; retry: () => void;
}) {
  return <>
    {reloading && <p role="status">Memuat ulang data…</p>}
    {reloadError && <div role="alert" className="notice notice--error">
      Data belum diperbarui. Isian tetap tersedia. Muat ulang sebelum menyimpan.
    </div>}
    {(failed || reloadError) && <div>
      <button className="text-action" type="button" onClick={retry}>Muat ulang data</button>
    </div>}
  </>;
}

function ClosingForm({ day, reloadError, reloading, reload, onSaved }: {
  day: ClosingData;
  reloadError: string;
  reloading: boolean;
  reload: () => void;
  onSaved: () => void;
}) {
  const navigate = useNavigate();
  const confirm = useConfirmAction();
  const showToast = useToast();
  const { send, sending, failed, clearFailure } = useJsonAction();
  const [edits, setEdits] = useState<ClosingEdits>({});
  const [attempted, setAttempted] = useState(false);
  const draft = deriveClosingDraft(day, edits);
  const busy = sending || reloading;
  const blocked = busy || Boolean(reloadError);
  const needsProcessing = draft.units.processed > 0;
  const dryingPath = `/roti-kering?tanggal=${day.businessDate}`;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked) return;
    if (!draft.ready) {
      setAttempted(true);
      event.currentTarget.querySelector<HTMLInputElement>('input[data-incomplete="true"]')?.focus();
      return;
    }
    if (!await confirm({
      title: "Tutup hari ini?",
      description: "Rencana yang tersisa akan ditutup. Hasil olahan dapat dicatat setelah pengolahan selesai.",
      confirmLabel: "Konfirmasi tutup hari",
    })) return;
    const result = await send<{ processedUnits: number }>(`/api/closing/${day.businessDate}`, { selections: draft.selections });
    if (!result) return;
    onSaved();
    showToast("success", result.processedUnits > 0 ? "Hari ditutup. Sisa roti masuk antrean olahan." : "Hari berhasil ditutup.");
    if (result.processedUnits > 0) navigate(dryingPath);
    else reload();
  }

  return (
    <>
      <DailyCounts items={day.items} />
      <form className="closing-form" onSubmit={submit} aria-busy={busy}>
        <div className="closing-layout">
          <section className="panel closing-allocation" aria-labelledby="closing-allocation-title">
            <h2 id="closing-allocation-title">{day.closed ? "Hasil pemilahan" : "Pilah sisa roti"}</h2>
            <fieldset disabled={busy} aria-labelledby="closing-allocation-title">
              <AllocationTable day={day} draft={draft} attempted={attempted}
                onChange={(code, choice) => setEdits((current) => ({ ...current, [code]: choice }))} />
            </fieldset>
            <ClosingStatus draft={draft} day={day} />
          </section>
          <ClosingSummary units={draft.units} wasteCostIdr={draft.wasteCostIdr} items={day.items} />
        </div>
        <MaterialUsage items={day.materialUsage} />
        <ClosingFeedback reloading={reloading} reloadError={reloadError} failed={failed}
          retry={() => { clearFailure(); reload(); }} />
        <div className="closing-footer">
          {day.closed ? (
            <>
              {needsProcessing && <Link className="button button--outline" to={dryingPath}>Buka olahan sisa</Link>}
              <NextDayButton date={day.businessDate} onNextDay={onSaved} />
            </>
          ) : (
            <>
              <Link className="button button--outline" to="/penjualan">Kembali ke penjualan</Link>
              <button className="button button--primary" type="submit" disabled={blocked}>
                {sending ? "Menyimpan…" : needsProcessing ? "Tutup hari dan buka olahan" : "Simpan dan tutup hari"}
              </button>
            </>
          )}
        </div>
      </form>
    </>
  );
}

function NextDayButton({ date, onNextDay }: { date: string; onNextDay: () => void }) {
  const navigate = useNavigate();
  const { save, sending } = useOperationWrite(date);
  const showToast = useToast();

  async function open() {
    if (await save("next")) {
      onNextDay();
      showToast("success", "Hari operasional baru dibuka. Periksa stok pagi.");
      navigate("/stok-pagi");
    }
  }

  return (
    <button className="button button--outline" type="button" disabled={sending} onClick={open}>
      {sending ? "Membuka hari…" : "Mulai hari berikutnya"}
    </button>
  );
}

function ClosingHeading({ day }: { day?: ClosingData | null }) {
  return (
    <PageHeading title="Tutup hari" description={day?.closed ? "Hari sudah ditutup. Hasil pemilahan sudah tersimpan."
      : "Hitung roti yang tersisa di toko. Cocokkan hasil hitung fisik dengan sisa tercatat untuk tiap produk, lalu pilah rotinya."}
      actions={day?.closed && <Link className="button button--primary" to={`/laporan?tanggal=${day.businessDate}`}>
        Lihat laporan hari ini
      </Link>} />
  );
}

export function ClosingPage({ onSaved }: { onSaved: () => void }) {
  const { data, error, reload, reloading } = useApiData<ClosingData | null>("/api/closing");
  let content;
  if (data === undefined || (error && !data)) {
    content = <PageState error={error} retry={reload} />;
  } else if (!data) {
    content = <p className="state-panel">Belum ada data operasional untuk ditutup.</p>;
  } else if (!data.closed && data.items.some((item) => !item.morningConfirmed)) {
    content = (
      <div className="state-panel">
        <h2>Konfirmasi stok pagi sebelum menutup hari</h2>
        <Link className="button button--primary" to="/stok-pagi">Periksa stok pagi</Link>
      </div>
    );
  } else {
    content = <ClosingForm key={`${data.businessDate}-${data.closed}`} day={data} reload={reload}
      reloading={reloading} reloadError={error} onSaved={onSaved} />;
  }
  return (
    <>
      <ClosingHeading day={data} />
      {content}
    </>
  );
}
