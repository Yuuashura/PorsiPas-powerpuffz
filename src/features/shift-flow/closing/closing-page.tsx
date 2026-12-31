import { useRef, type SubmitEvent } from "react";
import { Link } from "react-router-dom";
import type { MaterialStock } from "../../../../shared/inventory";
import type { ProductionDashboard, ShiftEnding, ShiftInfo, ShiftProduct, ShiftSubmission } from "../../../../shared/shifts";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { PageHeading } from "../../../components/page-heading";
import { OutdatedNotice, PageState, StatePanel } from "../../../components/page-state";
import { QuantityField } from "../../../components/quantity-field";
import { SubmitButton } from "../../../components/submit-button";
import { useApiData } from "../../../lib/api";
import { usePageNavigate } from "../../../lib/page-navigate";
import { formatNumber } from "../../../lib/format";
import { useJsonAction } from "../../../components/use-json-action";
import { StockCountRow, stockCountFieldNames } from "./stock-count-row";

const usageFieldName = (materialCode: string) => `usage-${materialCode}`;

function UsageFields({ materials }: { materials: MaterialStock[] }) {
  return (
    <section className="panel form-stack">
      <h2>Pemakaian bahan hari ini</h2>
      {materials.length ? <>
        <p className="muted">Isi 0 untuk bahan yang tidak dipakai.</p>
        <div className="field-grid">
          {materials.map((material) => <QuantityField key={material.code}
            label={`${material.name} (gram)`} hint={`Stok tercatat ${formatNumber(material.stockGrams)} g`}
            name={usageFieldName(material.code)} max={material.stockGrams} />)}
        </div>
      </> : <p className="muted">Belum ada bahan yang terdaftar.</p>}
    </section>
  );
}

/** What differs between handing over to the next shift and closing the day. */
const endings = {
  handover: {
    title: "Ganti shift",
    description: "Hitung roti yang ada dan pilih yang akan diolah. Sisanya diteruskan ke shift berikutnya.",
    question: (shiftNumber: number) => `Akhiri shift ${shiftNumber}?`,
    consequence: "Hitungan stok dan pilihan roti yang akan diolah akan disimpan untuk serah terima.",
    confirmLabel: "Konfirmasi ganti shift",
    saved: "Serah terima shift tersimpan.",
  },
  closing: {
    title: "Tutup hari",
    description: "Hitung sisa roti dan isi pemakaian bahan. Seluruh sisa masuk antrean roti kering.",
    question: () => "Tutup hari produksi?",
    consequence: "Hasil hitung stok dan pemakaian bahan akan disimpan. Sisa roti masuk antrean olahan.",
    confirmLabel: "Konfirmasi tutup hari",
    saved: "Hari produksi ditutup.",
  },
};

/** At closing every piece of bread that is left goes to processing, so the staff only count it. */
function readResults(fields: FormData, products: ShiftProduct[], materials: MaterialStock[], ending: ShiftEnding) {
  const read = (name: string) => Number(fields.get(name));
  return {
    counts: products.map(({ product }) => {
      const { physical, drying } = stockCountFieldNames(product.code);
      return { productCode: product.code, physicalUnits: read(physical), dryingUnits: read(ending === "closing" ? physical : drying) };
    }),
    usage: materials.map(({ code }) => ({ materialCode: code, usedGrams: read(usageFieldName(code)) })),
  };
}

type ShiftFormProps = { dashboard: ProductionDashboard; shift: ShiftInfo; reload: () => void };

function ShiftForm({ dashboard, shift, ending, materials, reload }: ShiftFormProps & { ending: ShiftEnding; materials: MaterialStock[] }) {
  const confirm = useConfirmAction();
  const { send, sending, failed, clearFailure } = useJsonAction();
  const showToast = useToast();
  const requestId = useRef<string>(null);
  const leadTo = usePageNavigate();
  const { businessDate, products } = dashboard;
  const { question, consequence, confirmLabel, saved } = endings[ending];
  const isDayClosing = ending === "closing";

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const results = readResults(new FormData(event.currentTarget), products, materials, ending);
    requestId.current ??= crypto.randomUUID();
    const submission: ShiftSubmission = { id: requestId.current, revision: shift.revision, ending, ...results };
    if (!await confirm({ title: question(shift.shiftNumber), description: consequence, confirmLabel })) return;
    if (await send(`/api/shifts/${businessDate}/${shift.shiftNumber}/end`, submission)) {
      reload();
      showToast("success", saved);
      leadTo(isDayClosing ? `/laporan?date=${businessDate}` : "/");
    }
  }

  return (
    <form className="operation-flow" onSubmit={submit} aria-busy={sending}>
      <section className="panel form-stack">
        <h2>Stok fisik shift {shift.shiftNumber} (buah)</h2>
        {products.length ? products.map((item) =>
          <StockCountRow key={item.product.code} item={item} isDayClosing={isDayClosing} />)
          : <p className="muted">Belum ada jenis roti yang terdaftar.</p>}
      </section>
      {isDayClosing && <UsageFields materials={materials} />}
      {failed && <div><button className="text-action" type="button" onClick={() => { clearFailure(); reload(); }}>
        Muat ulang data
      </button></div>}
      <div className="page-actions operation-footer">
        <Link className="button button--outline" to="/">Kembali ke dasbor</Link>
        <SubmitButton sending={sending}>{confirmLabel}</SubmitButton>
      </div>
    </form>
  );
}

function ClosingForm({ dashboard, shift, reload }: ShiftFormProps) {
  const { data: materials, error, reload: reloadMaterials } = useApiData<MaterialStock[]>("/api/inventory/materials");
  if (!materials) return <PageState error={error} retry={reloadMaterials} />;
  return (
    <>
      <OutdatedNotice error={error} retry={reloadMaterials} />
      <ShiftForm dashboard={dashboard} shift={shift} ending="closing" materials={materials}
        reload={() => { reloadMaterials(); reload(); }} />
    </>
  );
}

function InactiveShift({ closed }: { closed: boolean }) {
  return (
    <StatePanel>
      <p>{closed ? "Hari produksi sudah ditutup." : "Belum ada shift aktif."}</p>
      <Link className="button button--outline" to={closed ? "/laporan" : "/produksi"}>
        {closed ? "Buka laporan" : "Buka produksi"}
      </Link>
    </StatePanel>
  );
}

function ActiveShift({ ending, ...form }: ShiftFormProps & { ending: ShiftEnding }) {
  // Only closing the day asks for the materials that were used.
  return ending === "closing" ? <ClosingForm {...form} /> : <ShiftForm {...form} ending={ending} materials={[]} />;
}

export function ClosingPage({ data: dashboard, ending, reload }: {
  data: ProductionDashboard; ending: ShiftEnding; reload: () => void;
}) {
  const { businessDate, shift } = dashboard;
  const { title, description } = endings[ending];
  return (
    <>
      <PageHeading title={title} description={description} />
      {shift && !shift.endedAt
        ? <ActiveShift key={`${businessDate}/${shift.shiftNumber}/${shift.revision}`} dashboard={dashboard} shift={shift} ending={ending} reload={reload} />
        : <InactiveShift closed={shift !== null} />}
    </>
  );
}
