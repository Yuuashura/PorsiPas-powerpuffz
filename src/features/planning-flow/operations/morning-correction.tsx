import { useState, type SubmitEvent } from "react";
import { morningCountLimits, type DayProduct } from "../../../../shared/operations";
import { FormDialog } from "../../../components/form-dialog";
import { QuantityField } from "../../../components/quantity-field";
import { SubmitButton } from "../../../components/submit-button";
import { useJsonAction } from "../../../components/use-json-action";
import { formatNumber } from "../../../lib/format";
import { assessCorrection, correctionProblem } from "./morning-draft";

type Outcome = ReturnType<typeof assessCorrection>;

/** What the new number does to the note that the bread sold out, or an empty string. */
function describeStockout({ stockout: noted, unmetUnits, morningUnits }: DayProduct, { units, stockout }: NonNullable<Outcome>) {
  if (stockout === "noted") return "Roti ini tercatat habis. Isi permintaan yang belum terpenuhi di Catat penjualan.";
  if (!noted || units < morningUnits) return "";
  if (stockout === "cleared") return "Catatan stok habis ikut dihapus, karena rotinya ternyata masih ada.";
  return `${formatNumber(unmetUnits ?? 0)} permintaan yang belum terpenuhi tetap dihitung. Perbarui di Catat penjualan jika pembelinya sudah dilayani.`;
}

function CorrectionOutcome({ product, outcome }: { product: DayProduct; outcome: Outcome }) {
  if (!outcome) return <p>Hitung lagi rotinya, lalu isi jumlah yang benar. Stok, limbah, dan kebutuhan produksi ikut menyesuaikan.</p>;
  const { availableUnits, wasteUnits } = outcome;
  const stockoutNote = describeStockout(product, outcome);
  return <>
    <p><strong>Stok siap jual menjadi {formatNumber(availableUnits)} roti.</strong></p>
    {product.carriedOver && <p>{wasteUnits ? `${formatNumber(wasteUnits)} roti tercatat sebagai limbah pagi.` : "Tidak ada limbah pagi."}</p>}
    {stockoutNote && <p>{stockoutNote}</p>}
  </>;
}

/** Corrects the morning count of one bread that was confirmed already. */
export function MorningCorrection({ product, date, reload, onSaved, onClose }: {
  product: DayProduct; date: string; reload: () => void; onSaved: (message: string) => void; onClose: () => void;
}) {
  const { send, sending, failed, clearFailure } = useJsonAction();
  const [quantity, setQuantity] = useState("");
  const { code, name, morningUnits, openingUnits } = product;
  const { min, max } = morningCountLimits(product);
  const outcome = assessCorrection(product, quantity);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!outcome || sending) return;
    const { units } = outcome;
    const correction = { units, expectedUnits: morningUnits };
    if (!await send(`/api/operation-days/${date}/morning/${encodeURIComponent(code)}`, correction, "PUT")) return;
    onSaved(`Stok pagi ${name} menjadi ${formatNumber(units)} roti. Periksa lagi rencana produksinya.`);
  }

  return (
    <FormDialog title={`Ubah hitungan ${name}`} onClose={onClose}
      intro={`Sekarang tercatat ${formatNumber(morningUnits)} roti layak jual dari ${formatNumber(openingUnits)} roti di Catatan tutup.`}>
      <form className="form-stack" onSubmit={submit} aria-busy={sending}>
        <QuantityField label="Layak jual" unit="roti" max={max} readOnly={sending} hint={`Isi ${formatNumber(min)} sampai ${formatNumber(max)}.`}
          rule={(text) => correctionProblem(product, text)} value={quantity} onChange={(event) => setQuantity(event.target.value)} />
        <div className="notice" role="status"><CorrectionOutcome product={product} outcome={outcome} /></div>
        {failed && (
          <button className="text-action" type="button" onClick={() => { clearFailure(); reload(); }}>Muat ulang data</button>
        )}
        <div className="action-dialog__buttons">
          <button className="button button--outline" type="button" onClick={onClose}>Batal</button>
          <SubmitButton sending={sending}>Simpan hitungan</SubmitButton>
        </div>
      </form>
    </FormDialog>
  );
}
