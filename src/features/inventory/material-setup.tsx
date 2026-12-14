import { notifyMaterialStockChange } from "../../lib/material-stock-change";
import { useJsonAction } from "../../lib/use-json-action";
import { MAX_STOCK_GRAMS, type MaterialStock } from "../../../shared/inventory";

export function NewMaterialForm({ onSaved }: { onSaved: (message: string) => void }) {
  const { send, sending, error } = useJsonAction();
  return (
    <details className="panel material-setup">
      <summary>Daftarkan bahan baku</summary>
      <form className="operation-editor" onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const fields = new FormData(form);
        const result = await send<{ code: string }>("/api/inventory/materials", {
          code: String(fields.get("code")).trim().toUpperCase(), name: fields.get("name"),
          stockGrams: Number(fields.get("stock")), costPerKgIdr: Number(fields.get("price")),
        });
        if (result) {
          form.reset();
          notifyMaterialStockChange();
          onSaved("Bahan baru tersimpan.");
        }
      }}>
        <div className="stage-counts">
          <label className="stacked-field">Nama bahan<input name="name" required maxLength={80} /></label>
          <label className="stacked-field">Kode bahan<input name="code" required maxLength={20} placeholder="TEPUNG" /></label>
          <label className="stacked-field">Stok awal (gram)<input name="stock" required type="number" min={0} max={MAX_STOCK_GRAMS} defaultValue={0} /></label>
          <label className="stacked-field">Harga per kg (Rp)<input name="price" required type="number" min={0} max={MAX_STOCK_GRAMS} /></label>
        </div>
        {error && <p className="notice notice--error" role="alert">{error}</p>}
        <button type="submit" className="button button--primary" disabled={sending}>Simpan bahan baru</button>
      </form>
    </details>
  );
}

export function MaterialPriceForm({ material, onSaved }: { material: MaterialStock; onSaved: (message: string) => void }) {
  const { send, sending, error } = useJsonAction();
  return (
    <details className="panel material-setup">
      <summary>Ubah harga {material.name}</summary>
      <form className="operation-editor" onSubmit={async (event) => {
        event.preventDefault();
        const value = new FormData(event.currentTarget).get("price");
        if (await send(`/api/inventory/materials/${material.code}/price`, { costPerKgIdr: Number(value) }, "PUT")) {
          notifyMaterialStockChange();
          onSaved("Harga bahan tersimpan.");
        }
      }}>
        <label className="stacked-field">Harga per kg (Rp)<input name="price" required min={0} max={MAX_STOCK_GRAMS} type="number" defaultValue={material.costPerKgIdr} /></label>
        {error && <p className="notice notice--error" role="alert">{error}</p>}
        <button type="submit" className="button button--primary" disabled={sending}>Simpan harga</button>
      </form>
    </details>
  );
}
