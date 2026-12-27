import { Link, useNavigate } from "react-router-dom";
import { normalizeCatalogCode } from "../../../shared/catalog";
import { MAX_STOCK_GRAMS, type MaterialStock } from "../../../shared/inventory";
import { useConfirmAction } from "../../components/action-confirmation";
import { PageHeading } from "../../components/page-heading";
import { QuantityField } from "../../components/quantity-field";
import { formatMoney } from "../../lib/format";
import { notifyMaterialStockChange } from "../../lib/material-stock-change";
import { useJsonAction } from "../../lib/use-json-action";

export function MaterialCreatePage({ onSaved, planning = false }: { onSaved: () => void; planning?: boolean }) {
  const navigate = useNavigate();
  const { send, sending, error } = useJsonAction();
  return (
    <>
      <PageHeading title="Tambah bahan baku" description="Daftarkan bahan baru dan catat stok yang tersedia sekarang." />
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
          navigate("/persediaan", { state: { successMessage: `${name} ditambahkan ke persediaan.` } });
        }
      }}>
        <div className="stage-counts">
          <label className="stacked-field">Nama bahan<input name="name" required maxLength={80} /></label>
          <label className="stacked-field">Kode bahan<input name="code" required maxLength={20} placeholder="TEPUNG" /></label>
          <QuantityField label="Stok awal (gram)" name="stock" max={MAX_STOCK_GRAMS} defaultValue={0} />
          {planning && <QuantityField label="Harga per kilogram (Rp)" name="price" max={MAX_STOCK_GRAMS} />}
        </div>
        {error && <p className="notice notice--error" role="alert">{error}</p>}
        <div className="closing-footer operation-footer">
          <Link className="button button--outline" to="/persediaan">Kembali ke persediaan</Link>
          <button type="submit" className="button button--primary" disabled={sending}>
            {sending ? "Menyimpan…" : "Simpan bahan"}
          </button>
        </div>
      </form>
    </>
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
