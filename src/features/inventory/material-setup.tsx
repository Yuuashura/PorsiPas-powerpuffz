import { useNavigate } from "react-router-dom";
import { normalizeCatalogCode } from "../../../shared/catalog";
import { catalogCodeProblem, materialNameProblem } from "../../../shared/field-rules";
import { MAX_COST_IDR, MAX_STOCK_GRAMS } from "../../../shared/inventory";
import { useToast } from "../../components/action-toast";
import { TextField } from "../../components/form-field";
import { PageHeading } from "../../components/page-heading";
import { QuantityField } from "../../components/quantity-field";
import { notifyMaterialStockChange } from "../../lib/material-stock-change";
import { useJsonAction } from "../../lib/use-json-action";

export function MaterialCreatePage({ onSaved, planning = false }: { onSaved: () => void; planning?: boolean }) {
  const navigate = useNavigate();
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  return (
    <>
      <PageHeading title="Tambah bahan baku" back={{ to: "/persediaan", label: "Kembali ke persediaan" }}
        description="Daftarkan bahan baru dan catat stok yang tersedia sekarang." />
      <form className="panel operation-editor" aria-busy={sending} onSubmit={async (event) => {
        event.preventDefault();
        const fields = new FormData(event.currentTarget);
        const name = String(fields.get("name")).trim();
        const saved = await send<{ code: string }>("/api/inventory/materials", {
          name,
          code: normalizeCatalogCode(fields.get("code")),
          stockGrams: Number(fields.get("stock")),
          ...(planning ? { costPerKgIdr: Number(fields.get("price")) } : {}),
        });
        if (saved) {
          notifyMaterialStockChange();
          onSaved();
          showToast("success", `${name} ditambahkan ke persediaan.`);
          navigate("/persediaan");
        }
      }}>
        <div className="stage-counts">
          <TextField label="Nama bahan" name="name" required rule={materialNameProblem} maxLength={80} />
          <TextField label="Kode bahan" name="code" required rule={catalogCodeProblem} maxLength={20}
            placeholder="TEPUNG" autoCapitalize="characters" hint="Huruf, angka, atau tanda hubung, tanpa spasi." />
          <QuantityField label="Stok awal (gram)" name="stock" max={MAX_STOCK_GRAMS} defaultValue={0} />
          {planning && <QuantityField label="Harga per kilogram (Rp)" name="price" max={MAX_COST_IDR} />}
        </div>
        <div className="closing-footer operation-footer">
          <button type="submit" className="button button--primary" disabled={sending}>
            {sending ? "Menyimpan…" : "Simpan bahan"}
          </button>
        </div>
      </form>
    </>
  );
}
