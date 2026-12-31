import { useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { traysLeft } from "../../../../shared/planning";
import type { ProductionDay, ProductionProduct } from "../../../../shared/production";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { PageHeading } from "../../../components/page-heading";
import { OutdatedNotice, PageState } from "../../../components/page-state";
import { ProductIdentity } from "../../../components/product-identity";
import { SendButton } from "../../../components/submit-button";
import { formatNumber } from "../../../lib/format";
import { NoProducts } from "../no-products";
import { useOperationWrite } from "../operations/use-operation-day";
import { BakingTarget, TargetTable } from "./baking-target";
import { StageForm, type StageOutcome } from "./stage-form";
import { useProductionDay } from "./use-production-day";

/** Bread of the plan that never came out of the oven. */
function unbakedUnits({ plan, unitsPerTray, producedUnits }: ProductionProduct) {
  return plan ? Math.max(0, plan.plannedTrays * unitsPerTray - producedUnits) : 0;
}

function ClosePlan({ product, date, onSaved, onRefused }: StageOutcome & { product: ProductionProduct; date: string }) {
  const confirm = useConfirmAction();
  const { save, sending } = useOperationWrite(date);

  async function closePlan() {
    if (!await confirm({
      title: `Tutup rencana ${product.name}?`,
      description: `${formatNumber(unbakedUnits(product))} roti yang belum jadi akan dicatat sebagai selisih rencana. Loyang produk ini tidak bisa ditambah lagi hari ini.`,
      confirmLabel: "Tutup rencana",
    })) return;
    if (await save("production-close", { productCode: product.code })) onSaved(`Rencana ${product.name} ditutup.`, true);
    else onRefused();
  }

  return <SendButton sending={sending} busyLabel="Menutup rencana…" onSend={closePlan}>Tutup rencana</SendButton>;
}

type EditorProps = StageOutcome & { day: ProductionDay; product: ProductionProduct };

function ActivePlanControls({ product, day, ...outcome }: EditorProps) {
  const remainingTrays = traysLeft(day, product);
  if (remainingTrays === 0) return (
    <div className="notice">
      <p>{product.plan?.plannedTrays ? "Semua loyang pada rencana sudah dicatat." : "Rencana hari ini 0 loyang."}</p>
      <Link to={`/rencana-produksi?produk=${encodeURIComponent(product.code)}`}>Tambah loyang</Link>
    </div>
  );
  return (
    <>
      <StageForm product={product} date={day.businessDate} remainingTrays={remainingTrays} {...outcome} />
      <ClosePlan product={product} date={day.businessDate} {...outcome} />
    </>
  );
}

function EditorPanel({ product, title, children }: { product: ProductionProduct; title: string; children: ReactNode }) {
  return <section className="panel production-editor"><h2>{title}</h2><ProductIdentity product={product} />{children}</section>;
}

function ProductionEditor(props: EditorProps) {
  const { day, product } = props;
  const { plan } = product;
  const nextStage = "Konfirmasi tahap berikutnya";
  if (day.closed || plan?.closed) {
    return (
      <EditorPanel product={product} title={nextStage}>
        <div className="notice"><h3>Rencana ditutup</h3>
          {plan && <p>{formatNumber(unbakedUnits(product))} roti tidak terealisasi.</p>}</div>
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
  if (!plan) {
    return (
      <EditorPanel product={product} title="Buat rencana produksi">
        <Link className="button button--outline" to={`/rencana-produksi?produk=${encodeURIComponent(product.code)}`}>Bandingkan pilihan batch</Link>
      </EditorPanel>
    );
  }
  return (
    <EditorPanel product={product} title={traysLeft(day, product) === 0 ? "Tidak ada loyang tersisa" : nextStage}>
      <ActivePlanControls {...props} />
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
  const waitingCode = (finishedCode?: string) => day.products.find((bread) => bread.code !== finishedCode && traysLeft(day, bread) > 0)?.code;
  const [chosenCode, setChosenCode] = useState(productCode ?? waitingCode());
  const showToast = useToast();
  const product = day.products.find(({ code }) => code === chosenCode) ?? day.products[0];

  function saved(status: string, finished: boolean) {
    showToast("success", status);
    // A finished bread makes room for the next one that waits for the oven.
    if (finished) setChosenCode(waitingCode(product.code) ?? product.code);
    refresh();
  }

  return (
    <div className="operation-flow">
      <BakingTarget day={day} product={product} />
      <div className="two-column-layout">
        <TargetTable day={day} selected={product} onSelect={setChosenCode} />
        <ProductionEditor key={product.code} day={day} product={product} onSaved={saved} onRefused={refresh} />
      </div>
      <StageHistory day={day} />
      <div className="page-actions operation-footer">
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
