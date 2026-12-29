import { useState, type SubmitEvent } from "react";
import { FORECAST_HISTORY_DAYS, type DemandForecast, type ForecastDay } from "../../../../shared/forecast";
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
    <form className="operation-editor" onSubmit={submit} aria-busy={sending}>
      <div className="notice forecast-notice">
        <h3>Data {product.history.length} dari {FORECAST_HISTORY_DAYS} hari</h3>
        <p>Perkiraan otomatis tersedia setelah riwayat operasional produk cukup.</p>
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

export function ForecastResult({ day, product, onSaved }: { day: ForecastDay; product: DemandForecast; onSaved: () => void }) {
  const { wma, sma, estimateUnits } = product;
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
          <p className="muted">WMA memberi bobot 1–7 dari catatan terlama ke terbaru.</p>
        </>
      ) : <ManualForecast day={day} product={product} onSaved={onSaved} />}
    </aside>
  );
}
