import { MAX_COST_IDR, type MaterialStock } from "../../../shared/inventory";
import { FormDialog } from "../../components/form-dialog";
import { QuantityField } from "../../components/quantity-field";
import { SubmitButton } from "../../components/submit-button";
import { formatMoney } from "../../lib/format";
import { useJsonAction } from "../../components/use-json-action";

export function MaterialPriceDialog({ material, onSaved, onClose }: {
  material: MaterialStock; onSaved: (message: string) => void; onClose: () => void;
}) {
  const { send, sending } = useJsonAction();
  const { code, name, costPerKgIdr } = material;
  return (
    <FormDialog title={`Ubah harga ${name}`} onClose={onClose}
      intro={costPerKgIdr == null ? "Harga belum diisi." : `Harga sekarang ${formatMoney(costPerKgIdr)} per kg. Harga baru dipakai untuk perhitungan biaya berikutnya.`}>
      <form className="operation-editor" onSubmit={async (event) => {
        event.preventDefault();
        const price = Number(new FormData(event.currentTarget).get("price"));
        if (await send(`/api/inventory/materials/${encodeURIComponent(code)}/price`, { costPerKgIdr: price }, "PUT")) onSaved(`Harga ${name} diperbarui.`);
      }}>
        <QuantityField label="Harga per kilogram (Rp)" name="price" max={MAX_COST_IDR} defaultValue={costPerKgIdr ?? undefined} />
        <div className="action-dialog__buttons">
          <button className="button button--outline" type="button" onClick={onClose}>Batal</button>
          <SubmitButton sending={sending}>Simpan harga</SubmitButton>
        </div>
      </form>
    </FormDialog>
  );
}
