import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  allocatedUnits, closingActions, summarizeClosing,
  type Allocation, type ClosingAction, type ClosingData, type ClosingItem,
} from "../../../shared/closing";
import { PageState } from "../../components/page-state";
import { ProductIdentity } from "../../components/product-identity";
import { apiRequest, useApiData } from "../../lib/api";
import { formatMoney, formatNumber } from "../../lib/format";
import { useOperationWrite } from "../operations/use-operation-day";

const dailyCounts = [
  { key: "morningUnits", label: "Stok pagi", detail: "layak jual" },
  { key: "producedUnits", label: "Produksi aktual", detail: "selesai dibuat" },
  { key: "soldUnits", label: "Terjual", detail: "selama hari ini" },
  { key: "remainingUnits", label: "Sisa fisik", detail: "untuk dipilah" },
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

function ClosingSummary({ units, wasteCostIdr }: ReturnType<typeof summarizeClosing>) {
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
      {units.processed > 0 && <p className="muted">Catat jumlah keping setelah pengolahan selesai.</p>}
    </aside>
  );
}

function AllocationRow({ item, allocation, closed, onChange }: {
  item: ClosingItem;
  allocation: Allocation;
  closed: boolean;
  onChange: (productCode: string, action: ClosingAction, units: number) => void;
}) {
  const { product, remainingUnits, confirmedProcessingUnits } = item;
  const over = allocatedUnits(allocation) > remainingUnits;
  const helpId = `remaining-${product.code}`;

  return (
    <tr role="row">
      <th scope="row" role="rowheader">
        <ProductIdentity product={product} />
      </th>
      <td className="closing-remaining" id={helpId} role="cell">
        <span>{formatNumber(remainingUnits)}</span><span className="closing-mobile-label"> roti sisa</span>
        {over && <small className="allocation-error">Melebihi sisa</small>}
      </td>
      {closingActions.map(({ key, label }) => (
        <td key={key} data-action={key} role="cell">
          {closed || (key === "processed" && confirmedProcessingUnits !== null) ? (
            <><span className="closing-mobile-label">{label}</span><span>{formatNumber(allocation[key])}</span></>
          ) : (
            <label>
              <span className="closing-mobile-label">{label}</span>
              <input
                aria-label={`${label} ${product.name}`} aria-describedby={helpId}
                type="number" inputMode="numeric" min={0} max={remainingUnits} step={1}
                value={allocation[key] || ""} placeholder="0"
                onChange={(event) => onChange(product.code, key, event.target.valueAsNumber || 0)}
              />
            </label>
          )}
        </td>
      ))}
    </tr>
  );
}

function ClosingForm({ day, reload, onNextDay }: { day: ClosingData; reload: () => void; onNextDay: () => void }) {
  const navigate = useNavigate();
  const [allocations, setAllocations] = useState<Record<string, Allocation>>(() =>
    Object.fromEntries(day.items.map((item) => [item.product.code, item.allocation ?? {
      stored: 0, processed: item.confirmedProcessingUnits ?? 0, redirected: 0, discarded: 0,
    }])),
  );
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const remaining = day.items.reduce((total, item) => total + item.remainingUnits, 0);
  const { units, wasteCostIdr } = summarizeClosing(day.items, allocations);
  const ready = day.items.every(({ product, remainingUnits }) => {
    const allocation = allocations[product.code];
    return allocatedUnits(allocation) === remainingUnits
      && closingActions.every(({ key }) => Number.isInteger(allocation[key]) && allocation[key] >= 0);
  });
  const needsProcessing = units.processed > 0;
  const dryingPath = `/roti-kering?batch=olah-${day.businessDate}`;

  function update(productCode: string, action: ClosingAction, count: number) {
    setAllocations((current) => ({
      ...current,
      [productCode]: { ...current[productCode], [action]: count },
    }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || day.closed || sending) return;
    setSending(true);
    setError("");
    try {
      const result = await apiRequest<{ processedUnits: number }>(`/api/closing/${day.businessDate}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          selections: day.items.map(({ product }) => ({ productCode: product.code, allocation: allocations[product.code] })),
        }),
      });
      if (result.processedUnits > 0) navigate(dryingPath);
      else reload();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Pemilahan belum dapat disimpan.");
    } finally {
      setSending(false);
    }
  }

  return (
    <>
      <DailyCounts items={day.items} />
      <form className="closing-form" onSubmit={submit} aria-busy={sending}>
        <div className="closing-layout">
          <section className="panel closing-allocation" aria-labelledby="closing-allocation-title">
            <h2 id="closing-allocation-title">Pilah roti yang tidak laku</h2>
            {remaining > 0 ? (
              <fieldset disabled={sending}>
                <table className="allocation-table" role="table" aria-labelledby="closing-allocation-title">
                  <thead role="rowgroup">
                    <tr>
                      <th scope="col">Produk</th><th scope="col">Sisa</th>
                      {closingActions.map(({ key, label }) => <th key={key} scope="col">{label}</th>)}
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {day.items.filter((item) => item.remainingUnits > 0).map((item) => (
                      <AllocationRow key={item.product.code} item={item} allocation={allocations[item.product.code]} closed={day.closed} onChange={update} />
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">Total</th><td>{formatNumber(remaining)}</td>
                      {closingActions.map(({ key }) => <td key={key} data-action={key}>{formatNumber(units[key])}</td>)}
                    </tr>
                  </tfoot>
                </table>
              </fieldset>
            ) : <p className="closing-no-surplus muted">Semua roti habis terjual.</p>}
            <div className={`notice${ready ? " notice--success" : ""}`} role="status">
              <h3>{day.closed ? "Hari sudah ditutup" : `${formatNumber(allocatedUnits(units))} dari ${formatNumber(remaining)} roti sudah dipilah`}</h3>
              <p>{ready && units.stored > 0 ? "Roti yang disimpan akan diperiksa kembali besok pagi."
                : ready ? "Pemilahan lengkap." : "Samakan jumlah pilihan dengan sisa tiap produk."}</p>
            </div>
          </section>
          <ClosingSummary units={units} wasteCostIdr={day.closed ? day.wasteCostIdr ?? null : wasteCostIdr} />
        </div>
        {error && <div className="notice notice--error" role="alert">
          <p>{error}</p>
          <button className="text-action" type="button" onClick={() => { setError(""); reload(); }}>Muat ulang data</button>
        </div>}
        <div className="closing-footer">
          <Link className="button button--outline" to="/penjualan">Kembali ke penjualan</Link>
          {day.closed ? needsProcessing && <Link className="button button--primary" to={dryingPath}>Buka pengolahan</Link> : (
            <button className="button button--primary" type="submit" disabled={!ready || sending}>
              {sending ? "Menyimpan…" : needsProcessing ? "Simpan dan buka pengolahan" : "Simpan dan tutup hari"}
            </button>
          )}
          {day.closed && <NextDayButton date={day.businessDate} onNextDay={onNextDay} />}
        </div>
      </form>
    </>
  );
}

function NextDayButton({ date, onNextDay }: { date: string; onNextDay: () => void }) {
  const navigate = useNavigate();
  const { save, sending, error } = useOperationWrite(date);

  async function open() {
    if (await save("next")) {
      onNextDay();
      navigate("/stok-pagi");
    }
  }

  return (
    <>
      <button className="button button--outline" type="button" disabled={sending} onClick={open}>
        {sending ? "Membuka hari…" : "Mulai hari berikutnya"}
      </button>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
    </>
  );
}

export function ClosingPage({ onNextDay }: { onNextDay: () => void }) {
  const { data, error, reload } = useApiData<ClosingData | null>("/api/closing");
  return (
    <>
      <header className="page-heading closing-heading">
        <div>
          <h1>Tutup hari</h1>
          <p>Cocokkan sisa fisik dan tentukan perlakuan untuk masing-masing produk.</p>
        </div>
      </header>
      {error || data === undefined ? <PageState error={error} retry={reload} /> : !data ? (
        <p className="state-panel">Belum ada data operasional untuk ditutup.</p>
      ) : !data.closed && data.items.some((item) => !item.morningConfirmed) ? (
        <div className="state-panel">
          <h2>Konfirmasi stok pagi sebelum menutup hari</h2>
          <Link className="button button--primary" to="/stok-pagi">Periksa stok pagi</Link>
        </div>
      ) : (
        <ClosingForm key={`${data.businessDate}-${data.closed}`} day={data} reload={reload} onNextDay={onNextDay} />
      )}
    </>
  );
}
