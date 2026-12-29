import { useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { traysLeft } from "../../../../shared/planning";
import { productionBalance, type ProductionDay, type ProductionProduct } from "../../../../shared/production";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { PageHeading } from "../../../components/page-heading";
import { OutdatedNotice, PageState } from "../../../components/page-state";
import { ProductIdentity } from "../../../components/product-identity";
import { formatNumber } from "../../../lib/format";
import { NoProducts } from "../no-products";
import { useOperationWrite } from "../operations/use-operation-day";
import { BakingTarget, TargetTable } from "./baking-target";
import { StageForm } from "./stage-form";
import { useProductionDay } from "./use-production-day";

function ClosePlan({ product, date, remaining, onSaved }: {
  product: ProductionProduct; date: string; remaining: number; onSaved: (message: string) => void;
}) {
  const confirm = useConfirmAction();
  const { save, sending } = useOperationWrite(date);

  async function closePlan() {
    if (!await confirm({
      title: `Tutup rencana ${product.name}?`,
      description: `${formatNumber(remaining)} roti yang belum jadi akan dicatat sebagai selisih rencana. Loyang produk ini tidak bisa ditambah lagi hari ini.`,
      confirmLabel: "Tutup rencana",
    })) return;
    if (await save("production-close", { productCode: product.code })) onSaved(`Rencana ${product.name} ditutup.`);
  }

  return (
    <button type="button" className="button button--outline" disabled={sending} onClick={closePlan}>
      {sending ? "Menutup rencana…" : "Tutup rencana"}
    </button>
  );
}

type EditorProps = {
  day: ProductionDay; product: ProductionProduct; onSaved: (message: string) => void;
};

function ActivePlanControls({ product, day, onSaved, balance }: EditorProps & { balance: ReturnType<typeof productionBalance> }) {
  if (balance.remainingTrays === 0) return (
    <div className="notice">
      <p>{product.plan?.plannedTrays ? "Semua loyang pada rencana sudah dicatat." : "Rencana hari ini 0 loyang."}</p>
      <Link to={`/rencana-produksi?produk=${encodeURIComponent(product.code)}`}>Tambah loyang</Link>
    </div>
  );
  return (
    <>
      <StageForm product={product} date={day.businessDate} remainingTrays={balance.remainingTrays} onSaved={onSaved} />
      <ClosePlan product={product} date={day.businessDate} remaining={balance.remainingUnits} onSaved={onSaved} />
    </>
  );
}

function EditorPanel({ product, title, children }: { product: ProductionProduct; title: string; children: ReactNode }) {
  return <section className="panel production-editor"><h2>{title}</h2><ProductIdentity product={product} />{children}</section>;
}

function ProductionEditor({ day, product, onSaved }: EditorProps) {
  const { plan } = product;
  const balance = plan && productionBalance(plan, product.unitsPerTray, product.producedUnits);
  const nextStage = "Konfirmasi tahap berikutnya";
  if (day.closed || plan?.closed) {
    return (
      <EditorPanel product={product} title={nextStage}>
        <div className="notice"><h3>Rencana ditutup</h3>
          {balance && <p>{formatNumber(balance.remainingUnits)} roti tidak terealisasi.</p>}</div>
      </EditorPanel>
    );
  }
  if (!product.morningConfirmed) {
    return (
      <EditorPanel product={product} title={nextStage}>
        <div className="notice"><p>Konfirmasi stok pagi sebelum mulai produksi.</p><Link to="/stok-pagi">Periksa stok pagi</Link></div>
      </EditorPanel>
    );
  }
  if (!balance) {
    return (
      <EditorPanel product={product} title="Buat rencana produksi">
        <Link className="button button--outline" to={`/rencana-produksi?produk=${encodeURIComponent(product.code)}`}>Bandingkan pilihan batch</Link>
      </EditorPanel>
    );
  }
  return (
    <EditorPanel product={product} title={balance.remainingTrays === 0 ? "Tidak ada loyang tersisa" : nextStage}>
      <ActivePlanControls product={product} day={day} onSaved={onSaved} balance={balance} />
    </EditorPanel>
  );
}

function StageHistory({ day: { stages, products } }: { day: ProductionDay }) {
  if (!stages.length) return null;
  return (
    <section className="panel" aria-labelledby="stage-history-title">
      <h2 id="stage-history-title">Tahap terkonfirmasi</h2>
      <ul className="stock-history">
        {stages.map(({ id, productCode, trays, units }) => (
          <li key={id}>
            <strong>{products.find(({ code }) => code === productCode)?.name}</strong>
            <span>{formatNumber(trays)} loyang · {formatNumber(units)} roti jadi</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ProductionWorkspace({ day, refresh, productCode }: { day: ProductionDay; refresh: () => void; productCode: string | null }) {
  const [selectedCode, setSelectedCode] = useState(productCode
    ?? day.products.find((product) => traysLeft(day, product) > 0)?.code ?? day.products[0].code);
  const showToast = useToast();
  const product = day.products.find(({ code }) => code === selectedCode) ?? day.products[0];

  return (
    <div className="operation-flow">
      <BakingTarget day={day} product={product} />
      <div className="two-column-layout">
        <TargetTable day={day} selected={product} onSelect={setSelectedCode} />
        <ProductionEditor key={product.code} day={day} product={product} onSaved={(status) => { showToast("success", status); refresh(); }} />
      </div>
      <StageHistory day={day} />
      <div className="closing-footer operation-footer">
        <Link className="button button--outline" to="/tutup-hari">Tutup hari</Link>
        <Link className="button button--primary" to="/penjualan">Buka penjualan</Link>
      </div>
    </div>
  );
}

export function ProductionPage() {
  const { data, error, reload } = useProductionDay();
  const [search] = useSearchParams();
  const code = search.get("produk");
  return (
    <>
      <PageHeading title="Produksi hari ini"
        description="Lihat sisa loyang, lalu catat roti yang jadi setelah dipanggang. Roti yang dikonfirmasi langsung siap dijual." />
      {data === undefined ? <PageState error={error} retry={reload} /> : <OutdatedNotice error={error} retry={reload} />}
      {data === null && <NoProducts>Tambahkan produk roti sebelum mencatat produksi.</NoProducts>}
      {data && <ProductionWorkspace key={`${data.businessDate}-${code}`} productCode={code} day={data}
        refresh={reload} />}
    </>
  );
}
