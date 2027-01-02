import { useState, type SubmitEvent } from "react";
import { FORECAST_HISTORY_DAYS, type DemandForecast, type ForecastDay, type MeanErrors } from "../../../../shared/forecast";
import { isRecordedUnitCount, MAX_RECORDED_UNIT_COUNT } from "../../../../shared/counts";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { QuantityField } from "../../../components/quantity-field";
import { SubmitButton } from "../../../components/submit-button";
import { formatNumber } from "../../../lib/format";
import { useOperationWrite } from "../operations/use-operation-day";

const average = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 });

function ManualForecast({ day, product, onSaved }: { day: ForecastDay; product: DemandForecast; onSaved: () => void }) {
  const [units, setUnits] = useState(product.manualUnits?.toString() ?? "");
  const { save, sending } = useOperationWrite(day.businessDate);
  const showToast = useToast();
  const confirm = useConfirmAction();
  const ready = units !== "" && isRecordedUnitCount(Number(units));

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || sending || day.closed) return;
    if (product.manualUnits !== null && product.manualUnits !== Number(units) && !await confirm({
      title: `Perbarui perkiraan ${product.name}?`,
      description: `Rencana produksi akan memakai perkiraan ${formatNumber(Number(units))} roti.`,
      confirmLabel: "Perbarui perkiraan",
    })) return;
    if (await save("forecast", { productCode: product.code, units: Number(units) })) {
      showToast("success", "Perkiraan manual tersimpan.");
      onSaved();
    }
  }

  return (
    <form className="form-stack" onSubmit={submit} aria-busy={sending}>
      <div className="notice forecast-notice">
        <h3>Data {product.history.length} dari {FORECAST_HISTORY_DAYS} hari</h3>
        <p>Perkiraan otomatis memakai rata-rata tertimbang (WMA), dengan rata-rata biasa (SMA) sebagai pembanding.
          {!day.closed && " Salin penjualan lama di Masukkan riwayat penjualan awal, atau isi taksiranmu di bawah."}</p>
      </div>
      {day.closed ? (
        <p>{product.estimateUnits === null ? "Belum ada perkiraan manual." : `${formatNumber(product.estimateUnits)} roti · Perkiraan manual`}</p>
      ) : (
        <>
          <QuantityField label="Perkiraan permintaan" unit="roti" max={MAX_RECORDED_UNIT_COUNT} readOnly={sending}
            value={units} onChange={(event) => setUnits(event.target.value)} />
          <SubmitButton sending={sending}>Simpan perkiraan</SubmitButton>
        </>
      )}
    </form>
  );
}

/** With seven days and the weights 1 to 7, WMA minus SMA is exactly the slope of the line through those days. */
function describeTrend(wma: number, sma: number) {
  const breadsPerDay = wma - sma;
  if (Math.abs(breadsPerDay) < 0.5) return "WMA dan SMA hampir sama, jadi permintaan cenderung tetap.";
  return breadsPerDay > 0 ? "WMA di atas SMA, jadi permintaan cenderung naik." : "WMA di bawah SMA, jadi permintaan cenderung turun.";
}

/** Which average came closer to what buyers really asked for, so the choice for WMA can be checked in the shop itself. */
function MethodComparison({ errors }: { errors: MeanErrors | null }) {
  if (!errors) return <p className="muted">Ketepatan keduanya dibandingkan mulai catatan ke-{FORECAST_HISTORY_DAYS + 1} yang permintaannya diketahui.</p>;
  const { days, wma, sma } = errors;
  return (
    <div>
      <h3>Rata-rata meleset (MAE)</h3>
      <dl>
        <div><dt>WMA</dt><dd>{average.format(wma)} roti</dd></div>
        <div><dt>SMA</dt><dd>{average.format(sma)} roti</dd></div>
      </dl>
      <p className="muted section-note">Perkiraan dibandingkan dengan permintaan sebenarnya pada {formatNumber(days)} hari terakhir yang
        permintaannya diketahui. Makin kecil makin tepat.</p>
    </div>
  );
}

/** The sum behind the forecast, written out so that anyone can check it. */
export function ForecastBasis({ product: { history, wma, sma } }: { product: DemandForecast }) {
  const weights = history.reduce((sum, { weight }) => sum + weight, 0);
  const sumOf = (term: (day: DemandForecast["history"][number]) => string) => history.map(term).join(" + ");
  return (
    <div className="notice">
      <h2>Dasar perhitungan</h2>
      <p>Permintaan harian menjumlahkan penjualan dan permintaan yang masih belum terpenuhi saat tutup.</p>
      {wma !== null && sma !== null && <>
        <p><strong>WMA</strong>, rata-rata tertimbang, memberi bobot lebih besar pada hari terbaru:
          ({sumOf(({ demandUnits, weight }) => `${formatNumber(demandUnits)}×${weight}`)}) ÷ {weights} = {average.format(wma)}.
          Hasilnya dibulatkan menjadi perkiraan untuk rencana.</p>
        <p><strong>SMA</strong>, rata-rata biasa, hanya menjadi pembanding:
          ({sumOf(({ demandUnits }) => formatNumber(demandUnits))}) ÷ {history.length} = {average.format(sma)}.</p>
      </>}
    </div>
  );
}

export function ForecastResult({ day, product, onSaved }: { day: ForecastDay; product: DemandForecast; onSaved: () => void }) {
  const { wma, sma, estimateUnits, meanErrors } = product;
  const automatic = wma !== null && sma !== null && estimateUnits !== null;
  return (
    <aside className="panel forecast-result" aria-labelledby="forecast-result-title">
      <h2 id="forecast-result-title">{automatic ? "Perkiraan otomatis" : "Perkiraan manual"}</h2>
      {automatic ? (
        <>
          <div className="notice forecast-estimate">
            <span>Perkiraan untuk rencana</span>
            <strong>{formatNumber(estimateUnits)} roti</strong>
          </div>
          <dl>
            <div><dt>WMA</dt><dd>{average.format(wma)} roti</dd></div>
            <div><dt>SMA pembanding</dt><dd>{average.format(sma)} roti</dd></div>
          </dl>
          <p className="muted">{describeTrend(wma, sma)}</p>
          <MethodComparison errors={meanErrors} />
        </>
      ) : <ManualForecast day={day} product={product} onSaved={onSaved} />}
    </aside>
  );
}
