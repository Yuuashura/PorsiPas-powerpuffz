import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  allocatedUnits, closingActions, emptyAllocation, isClosingAllocation, summarizeClosing,
  type Allocation, type ClosingAction, type ClosingData, type ClosingItem,
} from "../../../../shared/closing";
import { MAX_OPERATION_UNITS } from "../../../../shared/operations";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { PageHeading } from "../../../components/page-heading";
import { PageState } from "../../../components/page-state";
import { ProductIdentity } from "../../../components/product-identity";
import { QuantityInput } from "../../../components/quantity-field";
import { useApiData } from "../../../lib/api";
import { formatMoney, formatNumber } from "../../../lib/format";
import { useJsonAction } from "../../../lib/use-json-action";
import { useOperationWrite } from "../operations/use-operation-day";
import { MaterialUsage } from "../material-usage";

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
      {units.processed > 0 && <p className="muted">Catat hasil sesuai satuan produk setelah pengolahan selesai.</p>}
    </aside>
  );
}

function AllocationRow({ item, allocation, closed, onChange }: {
  item: ClosingItem;
  allocation: Allocation;
  closed: boolean;
  onChange: (productCode: string, action: ClosingAction, units: number) => void;
}) {
  const { product, remainingUnits } = item;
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
          {closed ? (
            <><span className="closing-mobile-label">{label}</span><span>{formatNumber(allocation[key])}</span></>
          ) : (
            <label>
              <span className="closing-mobile-label">{label}</span>
              <QuantityInput
                aria-label={`${label} ${product.name}`} aria-describedby={helpId}
                max={Math.min(remainingUnits, MAX_OPERATION_UNITS)}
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

function ProcessingTargets({ day, allocations, selectedTargets, onChange }: {
  day: ClosingData;
  allocations: Record<string, Allocation>;
  selectedTargets: Record<string, string>;
  onChange: (productCode: string, targetCode: string) => void;
}) {
  const items = day.items.filter(({ remainingUnits }) => remainingUnits > 0);
  const isOpen = items.some(({ product }) => allocations[product.code].processed > 0);

  return (
    <section className="allocation-targets" data-open={isOpen} inert={!isOpen} aria-labelledby="processing-targets-title">
      <div className="allocation-targets__body">
        <h3 id="processing-targets-title">Tujuan olahan</h3>
        <div className="allocation-targets__fields">
          {items.map(({ product }) => {
            const targetCode = selectedTargets[product.code];
            const processedUnits = allocations[product.code].processed;
            const active = processedUnits > 0;
            const label = `${product.name} · ${formatNumber(processedUnits)} roti`;
            return day.closed ? (
              <div key={product.code} className="allocation-target" data-active={active}>
                <strong>{label}</strong>
                <p>{day.targets.find(({ code }) => code === targetCode)?.name ?? targetCode}</p>
              </div>
            ) : (
              <label key={product.code} className="stacked-field allocation-target" data-active={active} inert={!active}>
                <span>{label}</span>
                <select aria-label={`Tujuan olahan ${product.name}`} value={targetCode} required={active}
                  onChange={(event) => onChange(product.code, event.target.value)}>
                  <option value="">Pilih produk</option>
                  {day.targets.map(({ code, name, unit }) => <option key={code} value={code}>{name} ({unit})</option>)}
                </select>
              </label>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function ClosingForm({ day, reload, onSaved }: { day: ClosingData; reload: () => void; onSaved: () => void }) {
  const navigate = useNavigate();
  const confirm = useConfirmAction();
  const [allocations, setAllocations] = useState<Record<string, Allocation>>(() =>
    Object.fromEntries(day.items.map(({ product, allocation }) => [product.code, allocation ?? emptyAllocation()])));
  const [targets, setTargets] = useState(() =>
    Object.fromEntries(day.items.map(({ product, targetCode }) => [product.code, targetCode ?? ""])));
  const { send, sending, failed, clearFailure } = useJsonAction();
  const showToast = useToast();
  const remaining = day.items.reduce((total, item) => total + item.remainingUnits, 0);
  const { units, wasteCostIdr } = summarizeClosing(day.items, allocations);
  const ready = day.items.every(({ product, remainingUnits }) => {
    const allocation = allocations[product.code];
    return isClosingAllocation(allocation) && allocatedUnits(allocation) === remainingUnits
      && (allocation.processed === 0 || Boolean(targets[product.code]));
  });
  const needsProcessing = units.processed > 0;
  const dryingPath = `/roti-kering?tanggal=${day.businessDate}`;

  function update(productCode: string, action: ClosingAction, count: number) {
    setAllocations((current) => ({
      ...current,
      [productCode]: { ...current[productCode], [action]: count },
    }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || day.closed || sending) return;
    if (!await confirm({
      title: "Tutup hari ini?",
      description: "Rencana yang tersisa akan ditutup. Hasil olahan dapat dicatat setelah pengolahan selesai.",
      confirmLabel: "Konfirmasi tutup hari",
    })) return;
    const result = await send<{ processedUnits: number }>(`/api/closing/${day.businessDate}`, {
      selections: day.items.map(({ product }) => ({
        productCode: product.code, allocation: allocations[product.code], targetCode: targets[product.code] || null,
      })),
    });
    if (!result) return;
    onSaved();
    showToast("success", result.processedUnits > 0 ? "Hari ditutup. Sisa roti masuk antrean olahan." : "Hari berhasil ditutup.");
    if (result.processedUnits > 0) {
      navigate(dryingPath);
    } else reload();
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
                      <AllocationRow key={item.product.code} item={item} allocation={allocations[item.product.code]}
                        closed={day.closed} onChange={update} />
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">Total</th><td>{formatNumber(remaining)}</td>
                      {closingActions.map(({ key }) => <td key={key} data-action={key}>{formatNumber(units[key])}</td>)}
                    </tr>
                  </tfoot>
                </table>
                <ProcessingTargets day={day} allocations={allocations} selectedTargets={targets}
                  onChange={(code, target) => setTargets((current) => ({ ...current, [code]: target }))} />
              </fieldset>
            ) : <p className="closing-no-surplus muted">Semua roti habis terjual.</p>}
            <div className={`notice${ready ? " notice--success" : ""}`} role="status">
              <h3>{day.closed ? "Hari sudah ditutup" : `${formatNumber(allocatedUnits(units))} dari ${formatNumber(remaining)} roti sudah dipilah`}</h3>
              <p>{ready && units.stored > 0 ? "Roti yang disimpan akan diperiksa kembali besok pagi."
                : ready ? "Pemilahan lengkap." : "Samakan jumlah pilihan dengan sisa tiap produk dan pilih tujuan olah."}</p>
              {!day.closed && needsProcessing && !day.targets.length && <Link to="/produk/tambah">Daftarkan produk olahan</Link>}
            </div>
          </section>
          <ClosingSummary units={units} wasteCostIdr={day.closed ? day.wasteCostIdr ?? null : wasteCostIdr} />
        </div>
        <MaterialUsage items={day.materialUsage} />
        {failed && <div>
          <button className="text-action" type="button" onClick={() => { clearFailure(); reload(); }}>Muat ulang data</button>
        </div>}
        <div className="closing-footer">
          {day.closed ? (
            <>
              {needsProcessing && <Link className="button button--outline" to={dryingPath}>Buka olahan sisa</Link>}
              <NextDayButton date={day.businessDate} onNextDay={onSaved} />
            </>
          ) : (
            <>
              <Link className="button button--outline" to="/penjualan">Kembali ke penjualan</Link>
              <button className="button button--primary" type="submit" disabled={!ready || sending}>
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

export function ClosingPage({ onSaved }: { onSaved: () => void }) {
  const { data, error, reload } = useApiData<ClosingData | null>("/api/closing");
  return (
    <>
      <PageHeading title="Tutup hari" description={data?.closed ? "Hari sudah ditutup. Hasil pemilahan sudah tersimpan."
        : "Cocokkan hitungan sisa roti. Pilih jumlah yang disimpan, diolah, dialihkan, atau dibuang."}
        actions={data?.closed && <Link className="button button--primary" to={`/laporan?tanggal=${data.businessDate}`}>
          Lihat laporan hari ini
        </Link>} />
      {error || data === undefined ? <PageState error={error} retry={reload} /> : !data ? (
        <p className="state-panel">Belum ada data operasional untuk ditutup.</p>
      ) : !data.closed && data.items.some((item) => !item.morningConfirmed) ? (
        <div className="state-panel">
          <h2>Konfirmasi stok pagi sebelum menutup hari</h2>
          <Link className="button button--primary" to="/stok-pagi">Periksa stok pagi</Link>
        </div>
      ) : (
        <ClosingForm key={`${data.businessDate}-${data.closed}`} day={data} reload={reload} onSaved={onSaved} />
      )}
    </>
  );
}
