import { useState, type SubmitEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MAX_RECORDED_UNIT_COUNT } from "../../../../shared/counts";
import type { OperationDay } from "../../../../shared/operations";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { PageHeading } from "../../../components/page-heading";
import { PageState } from "../../../components/page-state";
import { ProductIdentity } from "../../../components/product-identity";
import { QuantityInput } from "../../../components/quantity-field";
import { SubmitButton } from "../../../components/submit-button";
import { formatNumber } from "../../../lib/format";
import { NoProducts } from "../no-products";
import { assessMorning, startMorningCounts, type MorningCounts } from "./morning-draft";
import { useOperationDay, useOperationWrite } from "./use-operation-day";
import "../../../components/card-table.css";

function MorningTable({ day, counts, change, sending }: {
  day: OperationDay; counts: MorningCounts; change: (code: string, count: string) => void; sending: boolean;
}) {
  return (
    <section className="panel" aria-labelledby="morning-table-title">
      <h2 id="morning-table-title">Sisa yang siap dijual</h2>
      <table className="operation-table card-table" role="table" aria-labelledby="morning-table-title">
        <thead><tr><th scope="col">Produk</th><th scope="col">Catatan tutup</th><th scope="col">Layak jual</th><th scope="col">Status</th></tr></thead>
        <tbody role="rowgroup">
          {day.products.map((product) => (
            <tr key={product.code} role="row">
              <th scope="row" role="rowheader"><ProductIdentity product={product} /></th>
              <td role="cell"><span className="card-table__label" aria-hidden="true">Catatan tutup</span>{formatNumber(product.openingUnits)} roti</td>
              <td role="cell">
                <span className="card-table__label" aria-hidden="true">Layak jual</span>
                {product.morningConfirmed || day.closed ? `${formatNumber(product.morningUnits)} roti` : (
                  <QuantityInput max={Math.min(product.openingUnits, MAX_RECORDED_UNIT_COUNT)}
                    aria-label={`Jumlah layak jual ${product.name}`} required disabled={sending}
                    value={counts[product.code]} onChange={(event) => change(product.code, event.target.value)} />
                )}
              </td>
              <td role="cell">
                <span className={`stock-badge${product.morningConfirmed ? " stock-badge--ready" : ""}`}>
                  {product.morningConfirmed ? "Terkonfirmasi" : "Perlu diperiksa"}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function MorningStatus({ assessment }: { assessment: ReturnType<typeof assessMorning> }) {
  const { confirmed, complete, fitUnits, unfitTotal } = assessment;
  const advice = complete ? "Stok bisa dijual setelah konfirmasi." : "Isi setiap jumlah sesuai stok yang disimpan.";
  return (
    <div className={`notice${complete ? " notice--success" : ""}`} role="status">
      <h2>Total {formatNumber(fitUnits)} roti layak jual</h2>
      <p>{confirmed ? "Stok pagi sudah dikonfirmasi." : advice}</p>
      {unfitTotal > 0 && <p>{formatNumber(unfitTotal)} roti tidak layak jual {confirmed ? "tercatat" : "akan tercatat"} di laporan limbah.</p>}
    </div>
  );
}

function MorningAction({ closed, confirmed, fitUnits, sending }: {
  closed: boolean; confirmed: boolean; fitUnits: number; sending: boolean;
}) {
  if (closed) return <Link className="button button--primary" to="/tutup-hari">Buka tutup hari</Link>;
  if (confirmed) return <Link className="button button--primary" to="/perkiraan">Buka perkiraan</Link>;
  return (
    <SubmitButton sending={sending} busyLabel="Mengonfirmasi…">{`Konfirmasi ${formatNumber(fitUnits)} roti`}</SubmitButton>
  );
}

function MorningForm({ day }: { day: OperationDay }) {
  const navigate = useNavigate();
  const { save, sending } = useOperationWrite(day.businessDate);
  const confirm = useConfirmAction();
  const showToast = useToast();
  const [counts, setCounts] = useState(() => startMorningCounts(day));
  const assessment = assessMorning(day, counts);
  const { confirmed, complete, unfit, fitUnits, unfitTotal } = assessment;

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!complete || confirmed || day.closed || sending) return;
    if (unfitTotal > 0 && !await confirm({
      title: `Catat ${formatNumber(unfitTotal)} roti tidak layak jual?`,
      description: `${unfit.map(({ name, units }) => `${name} ${formatNumber(units)} roti`).join(", ")}. Roti ini keluar dari stok dan masuk laporan limbah. Jumlahnya tidak bisa diubah setelah dikonfirmasi.`,
      confirmLabel: "Konfirmasi stok pagi",
    })) return;
    if (await save("morning", { counts: day.products.map(({ code }) => ({ productCode: code, units: Number(counts[code]) })) })) {
      showToast("success", `Stok pagi terkonfirmasi, ${formatNumber(fitUnits)} roti layak jual.`);
      navigate("/perkiraan");
    }
  }

  return (
    <form className="operation-flow" onSubmit={submit} aria-busy={sending}>
      <div className="notice">
        <h2>Jumlah awal berasal dari sisa yang disimpan</h2>
        <p>Periksa roti secara fisik. Isi 0 jika tidak ada yang layak jual. Selisih dari sisa yang disimpan kemarin masuk laporan limbah. Untuk produk baru, selisihnya hanya mengoreksi stok awal.</p>
      </div>
      <MorningTable day={day} counts={counts} sending={sending} change={(code, count) => setCounts({ ...counts, [code]: count })} />
      <MorningStatus assessment={assessment} />
      <div className="closing-footer operation-footer">
        <Link className="button button--outline" to="/">Kembali ke dasbor</Link>
        <MorningAction closed={day.closed} confirmed={confirmed} fitUnits={fitUnits} sending={sending} />
      </div>
    </form>
  );
}

function MorningContent() {
  const { data: day, error, reload } = useOperationDay();
  if (error || day === undefined) return <PageState error={error} retry={reload} />;
  if (!day?.products.length) return <NoProducts>Tambahkan produk roti untuk mulai memeriksa stok pagi.</NoProducts>;
  return <MorningForm key={day.businessDate} day={day} />;
}

export function MorningPage() {
  return (
    <>
      <PageHeading title="Periksa stok pagi" description="Konfirmasi jumlah roti yang layak dijual sebelum mencatat penjualan." />
      <MorningContent />
    </>
  );
}
