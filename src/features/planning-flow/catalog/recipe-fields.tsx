import { estimateRecipeCostIdr, type RecipeLine } from "../../../../shared/catalog";
import type { PricedMaterial } from "../../../../shared/inventory";
import { MAX_OPERATION_UNITS } from "../../../../shared/operations";
import { useState } from "react";
import { useConfirmAction } from "../../../components/action-confirmation";
import { QuantityInput } from "../../../components/quantity-field";
import { formatMoney, formatNumber } from "../../../lib/format";
import { Link } from "react-router-dom";

export function RecipeFields({ recipe, materials, unitsPerTray, change }: {
  recipe: RecipeLine[]; materials: PricedMaterial[]; unitsPerTray: number; change: (recipe: RecipeLine[]) => void;
}) {
  const confirm = useConfirmAction();
  const [message, setMessage] = useState("");
  const available = materials.filter(({ code }) => !recipe.some((line) => line.materialCode === code));
  const total = estimateRecipeCostIdr(recipe, materials);

  async function removeIngredient(index: number) {
    const material = materials.find(({ code }) => code === recipe[index].materialCode);
    if (!await confirm({
      title: material ? `Hapus ${material.name} dari resep?` : "Hapus baris bahan ini?",
      description: "Simpan produk untuk menerapkan perubahan pada resep.",
      confirmLabel: "Hapus baris",
      destructive: true,
    })) return;
    change(recipe.filter((_item, position) => index !== position));
    setMessage("Baris bahan dihapus dari formulir. Simpan produk untuk menerapkan perubahan.");
  }

  return (
    <section className="panel operation-editor">
      <h2>Resep per loyang</h2>
      <p className="muted">Satu loyang menghasilkan {formatNumber(unitsPerTray)} roti. Isi takaran tiap bahan dalam gram.</p>
      {materials.length === 0 && <p className="notice">Belum ada bahan baku. Daftarkan bahan di Persediaan sebelum menyusun resep.</p>}
      {recipe.length > 0 && <ul className="recipe-lines">
        {recipe.map((line, index) => (
          <li key={index} className="recipe-line">
            <label className="stacked-field"><span className="sr-only">Bahan {index + 1}</span>
              <select required value={line.materialCode} onChange={(event) => change(recipe.map((item, position) =>
                position === index ? { ...item, materialCode: event.target.value } : item))}>
                <option value="" disabled>Pilih bahan</option>
                {materials.filter(({ code }) => code === line.materialCode || available.some((item) => item.code === code))
                  .map(({ code, name, stockGrams }) => <option value={code} key={code}>{name} · {formatNumber(stockGrams)}{"\u00a0"}g</option>)}
              </select>
            </label>
            <label>
              <span className="sr-only">Takaran bahan {index + 1} dalam gram per loyang</span>
              <span className="quantity-input">
                <QuantityInput min={1} max={MAX_OPERATION_UNITS} required value={line.gramsPerTray || ""}
                  onChange={(event) => change(recipe.map((item, position) =>
                    position === index ? { ...item, gramsPerTray: Number(event.target.value) } : item))} />
                <span aria-hidden="true">g</span>
              </span>
            </label>
            {line.materialCode === "" && <small className="muted">Pilih bahan dulu.</small>}
            <button className="button button--outline" type="button" aria-label={`Hapus bahan ${index + 1}`}
              onClick={() => void removeIngredient(index)}>Hapus</button>
          </li>
        ))}
      </ul>}
      {message && <p className="notice notice--success" role="status">{message}</p>}
      <div className="catalog-filters">
        <button className="button button--outline" type="button"
          disabled={!available.length || recipe.some(({ materialCode }) => !materialCode) || recipe.length >= 40}
          onClick={() => change([...recipe, { materialCode: "", gramsPerTray: 0 }])}>Tambah baris bahan</button>
        <Link className="button button--outline" to="/persediaan">Buka persediaan</Link>
      </div>
      {total !== null && <div className="notice">
        <h3>Perkiraan biaya {formatMoney(Math.round(total))} per loyang</h3>
        <p>{unitsPerTray > 0 ? `${formatMoney(Math.round(total / unitsPerTray))} per roti. ` : ""}Biaya dicatat dengan harga saat produksi dikonfirmasi.</p>
      </div>}
    </section>
  );
}
