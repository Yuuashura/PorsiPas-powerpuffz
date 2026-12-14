import { useRef, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MAX_STOCK_GRAMS, type MaterialStock } from "../../../shared/inventory";
import type { ProductionDashboard, ShiftEnding, ShiftInfo, ShiftSubmission } from "../../../shared/shifts";
import { PageState } from "../../components/page-state";
import { useApiData } from "../../lib/api";
import { formatNumber } from "../../lib/format";
import { useJsonAction } from "../../lib/use-json-action";
import { StockCountRow } from "./stock-count-row";

function UsageFields({ materials }: { materials: MaterialStock[] }) {
  return (
    <section className="panel operation-editor">
      <h2>Pemakaian bahan hari ini</h2>
      {materials.length ? <>
        <p className="muted">Isi 0 untuk bahan yang tidak dipakai.</p>
        <div className="stage-counts">
          {materials.map((material) => <label className="stacked-field" key={material.code}>
            {material.name} (gram) <small className="muted">Stok tercatat {formatNumber(material.stockGrams)} g</small>
            <input name={`usage-${material.code}`} type="number" inputMode="numeric" required min={0} max={MAX_STOCK_GRAMS} step={1} />
          </label>)}
        </div>
      </> : <p className="muted">Belum ada bahan yang terdaftar.</p>}
    </section>
  );
}

function ShiftForm({ data, shift, ending, materials, reload }: {
  data: ProductionDashboard; shift: ShiftInfo; ending: ShiftEnding; materials: MaterialStock[]; reload: () => void;
}) {
  const { send, sending, error } = useJsonAction();
  const requestId = useRef<string>(null);
  const navigate = useNavigate();
  const closing = ending === "closing";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    requestId.current ??= crypto.randomUUID();
    const submission: ShiftSubmission = {
      id: requestId.current, revision: shift.revision, ending,
      counts: data.products.map(({ product }) => {
        const physicalUnits = Number(fields.get(`stock-${product.code}`));
        return { productCode: product.code, physicalUnits, dryingUnits: closing ? physicalUnits : Number(fields.get(`dry-${product.code}`)) };
      }),
      usage: materials.map(({ code }) => ({ materialCode: code, usedGrams: Number(fields.get(`usage-${code}`)) })),
    };
    if (await send(`/api/shifts/${data.businessDate}/${shift.shiftNumber}/end`, submission)) {
      reload();
      navigate(closing ? `/laporan?date=${data.businessDate}` : "/");
    }
  }

  return (
    <form className="operation-flow" onSubmit={submit} aria-busy={sending}>
      <section className="panel operation-editor">
        <h2>Stok fisik shift {shift.shiftNumber} (buah)</h2>
        {data.products.length ? data.products.map((item) =>
          <StockCountRow key={item.product.code} item={item} closing={closing} />)
          : <p className="muted">Belum ada jenis roti yang terdaftar.</p>}
      </section>
      {closing && <UsageFields materials={materials} />}
      {error && <div className="notice notice--error" role="alert">
        <p>{error}</p>
        <button className="text-action" type="button" onClick={reload}>Muat ulang data</button>
      </div>}
      <div className="closing-footer operation-footer">
        <Link className="button button--outline" to="/">Kembali ke dasbor</Link>
        <button className="button button--primary" type="submit" disabled={sending}>
          {sending ? "Menyimpan…" : closing ? "Konfirmasi closing" : "Konfirmasi ganti shift"}
        </button>
      </div>
    </form>
  );
}

function ClosingForm({ data, shift, reload }: { data: ProductionDashboard; shift: ShiftInfo; reload: () => void }) {
  const materials = useApiData<MaterialStock[]>("/api/inventory/materials");
  if (!materials.data || materials.error) return <PageState error={materials.error} retry={materials.reload} />;
  return <ShiftForm data={data} shift={shift} ending="closing" materials={materials.data}
    reload={() => { materials.reload(); reload(); }} />;
}

export function ClosingPage({ data, ending, reload }: {
  data: ProductionDashboard; ending: ShiftEnding; reload: () => void;
}) {
  const closing = ending === "closing";
  const { shift } = data;
  const key = `${data.businessDate}/${shift?.shiftNumber}/${shift?.revision}`;
  return (
    <>
      <header className="page-heading"><div>
        <h1>{closing ? "Tutup hari" : "Ganti shift"}</h1>
        <p>{closing ? "Hitung sisa roti dan isi pemakaian bahan. Seluruh sisa masuk antrean roti kering."
          : "Hitung roti yang ada dan pilih yang akan diolah. Sisanya diteruskan ke shift berikutnya."}</p>
      </div></header>
      {!shift || shift.endedAt ? <div className="state-panel">
        <p>{shift?.endedAt ? "Hari produksi sudah ditutup." : "Belum ada shift aktif."}</p>
        <Link className="button button--outline" to={shift?.endedAt ? "/laporan" : "/produksi"}>
          {shift?.endedAt ? "Buka laporan" : "Buka produksi"}
        </Link>
      </div> : closing ? <ClosingForm key={key} data={data} shift={shift} reload={reload} />
        : <ShiftForm key={key} data={data} shift={shift} ending={ending} materials={[]} reload={reload} />}
    </>
  );
}
