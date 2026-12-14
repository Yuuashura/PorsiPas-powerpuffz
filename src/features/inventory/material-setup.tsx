import { normalizeCatalogCode } from "../../../shared/catalog";
import { MAX_STOCK_GRAMS } from "../../../shared/inventory";
import { QuantityField } from "../../components/quantity-field";
import { useJsonAction } from "../../lib/use-json-action";

export function NewMaterialForm({ onSaved }: { onSaved: (message: string) => void }) {
  const { send, sending, error } = useJsonAction();
  return (
    <details className="panel material-setup">
      <summary>Daftarkan bahan baku</summary>
      <form className="operation-editor" onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const formFields = new FormData(form);
        const result = await send<{ code: string }>("/api/inventory/materials", {
          code: normalizeCatalogCode(formFields.get("code")), name: formFields.get("name"),
          stockGrams: Number(formFields.get("stock")),
        });
        if (result) {
          form.reset();
          onSaved("Bahan baru tersimpan.");
        }
      }}>
        <div className="stage-counts">
          <label className="stacked-field">Nama bahan<input name="name" required maxLength={80} /></label>
          <label className="stacked-field">Kode bahan<input name="code" required maxLength={20} placeholder="TEPUNG" /></label>
          <QuantityField label="Stok awal (gram)" name="stock" max={MAX_STOCK_GRAMS} defaultValue={0} />
        </div>
        {error && <p className="notice notice--error" role="alert">{error}</p>}
        <button type="submit" className="button button--primary" disabled={sending}>Simpan bahan baru</button>
      </form>
    </details>
  );
}
