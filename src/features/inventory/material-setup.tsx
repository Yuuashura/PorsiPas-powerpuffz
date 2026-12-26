import { normalizeCatalogCode } from "../../../shared/catalog";
import { MAX_STOCK_GRAMS, type MaterialStock } from "../../../shared/inventory";
import { useConfirmAction } from "../../components/action-confirmation";
import { QuantityField } from "../../components/quantity-field";
import { formatMoney } from "../../lib/format";
import { useJsonAction } from "../../lib/use-json-action";

export function NewMaterialForm({ onSaved, planning, defaultOpen }: {
  onSaved: (message: string) => void; planning: boolean; defaultOpen: boolean;
}) {
  const { send, sending, error } = useJsonAction();
  return (
    <details className="panel material-setup animated-details" open={defaultOpen || undefined}>
      <summary>Daftarkan bahan baku</summary>
      <form className="operation-editor" onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const formFields = new FormData(form);
        const result = await send<{ code: string }>("/api/inventory/materials", {
          code: normalizeCatalogCode(formFields.get("code")), name: formFields.get("name"),
          stockGrams: Number(formFields.get("stock")),
          ...(planning ? { costPerKgIdr: Number(formFields.get("price")) } : {}),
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
          {planning && <QuantityField label="Harga per kilogram (Rp)" name="price" max={MAX_STOCK_GRAMS} />}
        </div>
        {error && <p className="notice notice--error" role="alert">{error}</p>}
        <button type="submit" className="button button--primary" disabled={sending}>Simpan bahan baru</button>
      </form>
    </details>
  );
}

export function MaterialPriceForm({ material, onSaved }: { material: MaterialStock; onSaved: (message: string) => void }) {
  const confirm = useConfirmAction();
  const { send, sending, error } = useJsonAction();
  return (
    <form className="panel operation-editor" onSubmit={async (event) => {
      event.preventDefault();
      const costPerKgIdr = Number(new FormData(event.currentTarget).get("price"));
      if (!await confirm({
        title: `Perbarui harga ${material.name}?`,
        description: `Harga ${formatMoney(costPerKgIdr)} per kg akan dipakai untuk perhitungan biaya berikutnya.`,
        confirmLabel: "Perbarui harga",
      })) return;
      if (await send(`/api/inventory/materials/${encodeURIComponent(material.code)}/price`, { costPerKgIdr }, "PUT")) {
        onSaved(`Harga ${material.name} diperbarui.`);
      }
    }}>
      <h2>Harga {material.name}</h2>
      <QuantityField label="Harga per kilogram (Rp)" name="price" max={MAX_STOCK_GRAMS} defaultValue={material.costPerKgIdr ?? undefined} />
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <button className="button button--outline" type="submit" disabled={sending}>Simpan harga</button>
    </form>
  );
}
