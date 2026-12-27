import { useRef, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MAX_STOCK_GRAMS, type MaterialStock } from "../../../shared/inventory";
import type { ProductionDashboard, ShiftEnding, ShiftInfo, ShiftSubmission } from "../../../shared/shifts";
import { useConfirmAction } from "../../components/action-confirmation";
import { useToast } from "../../components/action-toast";
import { PageHeading } from "../../components/page-heading";
import { PageState } from "../../components/page-state";
import { QuantityField } from "../../components/quantity-field";
import { useApiData } from "../../lib/api";
import { formatNumber } from "../../lib/format";
import { useJsonAction } from "../../lib/use-json-action";
import { StockCountRow, stockCountFieldNames } from "./stock-count-row";

const usageFieldName = (materialCode: string) => `usage-${materialCode}`;

function UsageFields({ materials }: { materials: MaterialStock[] }) {
  return (
    <section className="panel operation-editor">
      <h2>Pemakaian bahan hari ini</h2>
      {materials.length ? <>
        <p className="muted">Isi 0 untuk bahan yang tidak dipakai.</p>
        <div className="stage-counts">
          {materials.map((material) => <QuantityField key={material.code}
            label={<>{material.name} (gram) <small className="muted">Stok tercatat {formatNumber(material.stockGrams)} g</small></>}
            name={usageFieldName(material.code)} max={MAX_STOCK_GRAMS} />)}
        </div>
      </> : <p className="muted">Belum ada bahan yang terdaftar.</p>}
    </section>
  );
}

function ShiftForm({ dashboard, shift, ending, materials, reload }: {
  dashboard: ProductionDashboard; shift: ShiftInfo; ending: ShiftEnding; materials: MaterialStock[]; reload: () => void;
}) {
  const confirm = useConfirmAction();
  const { send, sending, failed, clearFailure } = useJsonAction();
  const showToast = useToast();
  const requestId = useRef<string>(null);
  const navigate = useNavigate();
  const isDayClosing = ending === "closing";

  async function submitShiftResults(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formFields = new FormData(event.currentTarget);
    requestId.current ??= crypto.randomUUID();
    const submission: ShiftSubmission = {
      id: requestId.current, revision: shift.revision, ending,
      counts: dashboard.products.map(({ product }) => {
        const fieldNames = stockCountFieldNames(product.code);
        const physicalUnits = Number(formFields.get(fieldNames.physical));
        const dryingUnits = isDayClosing ? physicalUnits : Number(formFields.get(fieldNames.drying));
        return { productCode: product.code, physicalUnits, dryingUnits };
      }),
      usage: materials.map(({ code }) => ({ materialCode: code, usedGrams: Number(formFields.get(usageFieldName(code))) })),
    };
    if (!await confirm({
      title: isDayClosing ? "Tutup hari produksi?" : `Akhiri shift ${shift.shiftNumber}?`,
      description: isDayClosing ? "Hasil hitung stok dan pemakaian bahan akan disimpan. Sisa roti masuk antrean olahan."
        : "Hitungan stok dan pilihan roti yang akan diolah akan disimpan untuk serah terima.",
      confirmLabel: isDayClosing ? "Konfirmasi tutup hari" : "Konfirmasi ganti shift",
    })) return;
    if (await send(`/api/shifts/${dashboard.businessDate}/${shift.shiftNumber}/end`, submission)) {
      reload();
      showToast("success", isDayClosing ? "Hari produksi ditutup." : "Serah terima shift tersimpan.");
      navigate(isDayClosing ? `/laporan?date=${dashboard.businessDate}` : "/");
    }
  }

  return (
    <form className="operation-flow" onSubmit={submitShiftResults} aria-busy={sending}>
      <section className="panel operation-editor">
        <h2>Stok fisik shift {shift.shiftNumber} (buah)</h2>
        {dashboard.products.length ? dashboard.products.map((item) =>
          <StockCountRow key={item.product.code} item={item} isDayClosing={isDayClosing} />)
          : <p className="muted">Belum ada jenis roti yang terdaftar.</p>}
      </section>
      {isDayClosing && <UsageFields materials={materials} />}
      {failed && <div><button className="text-action" type="button" onClick={() => { clearFailure(); reload(); }}>
        Muat ulang data
      </button></div>}
      <div className="closing-footer operation-footer">
        <Link className="button button--outline" to="/">Kembali ke dasbor</Link>
        <button className="button button--primary" type="submit" disabled={sending}>
          {sending ? "Menyimpan…" : isDayClosing ? "Konfirmasi closing" : "Konfirmasi ganti shift"}
        </button>
      </div>
    </form>
  );
}

function ClosingForm({ dashboard, shift, reload }: { dashboard: ProductionDashboard; shift: ShiftInfo; reload: () => void }) {
  const { data: materials, error, reload: reloadMaterials } = useApiData<MaterialStock[]>("/api/inventory/materials");
  if (!materials || error) return <PageState error={error} retry={reloadMaterials} />;
  return <ShiftForm dashboard={dashboard} shift={shift} ending="closing" materials={materials}
    reload={() => { reloadMaterials(); reload(); }} />;
}

function InactiveShift({ closed }: { closed: boolean }) {
  return (
    <div className="state-panel">
      <p>{closed ? "Hari produksi sudah ditutup." : "Belum ada shift aktif."}</p>
      <Link className="button button--outline" to={closed ? "/laporan" : "/produksi"}>
        {closed ? "Buka laporan" : "Buka produksi"}
      </Link>
    </div>
  );
}

export function ClosingPage({ data: dashboard, ending, reload }: {
  data: ProductionDashboard; ending: ShiftEnding; reload: () => void;
}) {
  const isDayClosing = ending === "closing";
  const { shift } = dashboard;
  const shiftFormKey = `${dashboard.businessDate}/${shift?.shiftNumber}/${shift?.revision}`;
  return (
    <>
      <PageHeading title={isDayClosing ? "Tutup hari" : "Ganti shift"}
        description={isDayClosing ? "Hitung sisa roti dan isi pemakaian bahan. Seluruh sisa masuk antrean roti kering."
          : "Hitung roti yang ada dan pilih yang akan diolah. Sisanya diteruskan ke shift berikutnya."} />
      {!shift || shift.endedAt ? <InactiveShift closed={Boolean(shift?.endedAt)} /> : isDayClosing ? <ClosingForm key={shiftFormKey} dashboard={dashboard} shift={shift} reload={reload} />
        : <ShiftForm key={shiftFormKey} dashboard={dashboard} shift={shift} ending={ending} materials={[]} reload={reload} />}
    </>
  );
}
