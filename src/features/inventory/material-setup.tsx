import { normalizeCatalogCode } from "../../../shared/catalog";
import { catalogCodeProblem, materialNameProblem } from "../../../shared/field-rules";
import { MAX_COST_IDR, MAX_STOCK_GRAMS } from "../../../shared/inventory";
import { useToast } from "../../components/action-toast";
import { TextField } from "../../components/form-field";
import { PageHeading } from "../../components/page-heading";
import { QuantityField } from "../../components/quantity-field";
import { SubmitButton } from "../../components/submit-button";
import { notifyStockChange } from "../../lib/stock-refresh";
import { usePageNavigate } from "../../lib/page-navigate";
import { useJsonAction } from "../../components/use-json-action";

export function MaterialCreatePage({ planning = false }: { planning?: boolean }) {
  const leadTo = usePageNavigate();
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  return (
    <>
      <PageHeading title="Tambah bahan baku" back={{ to: "/persediaan", label: "Kembali ke persediaan" }}
        description="Daftarkan bahan baru dan catat stok yang tersedia sekarang." />
      <form className="panel form-stack" aria-busy={sending} onSubmit={async (event) => {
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
          notifyStockChange();
          showToast("success", `${name} ditambahkan ke persediaan.`);
          leadTo("/persediaan");
        }
      }}>
        <div className="field-grid">
          <TextField label="Nama bahan" name="name" required rule={materialNameProblem} maxLength={80} />
          <TextField label="Kode bahan" name="code" required rule={catalogCodeProblem} maxLength={20}
            placeholder="TEPUNG" autoCapitalize="characters" hint="Huruf, angka, atau tanda hubung, tanpa spasi." />
          <QuantityField label="Stok awal (gram)" name="stock" max={MAX_STOCK_GRAMS} defaultValue={0} />
          {planning && <QuantityField label="Harga per kilogram (Rp)" name="price" max={MAX_COST_IDR} />}
        </div>
        <div className="page-actions operation-footer">
          <SubmitButton sending={sending}>Simpan bahan</SubmitButton>
        </div>
      </form>
    </>
  );
}
