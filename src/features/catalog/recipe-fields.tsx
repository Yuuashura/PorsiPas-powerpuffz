import { type RecipeLine } from "../../../shared/catalog";
import type { MaterialStock } from "../../../shared/inventory";
import { formatMoney, formatNumber } from "../../lib/format";
import { Link } from "react-router-dom";

export function RecipeFields({ recipe, materials, unitsPerTray, change }: {
  recipe: RecipeLine[]; materials: MaterialStock[]; unitsPerTray: number; change: (recipe: RecipeLine[]) => void;
}) {
  const available = materials.filter(({ code }) => !recipe.some((line) => line.materialCode === code));
  const price = (line: RecipeLine) =>
    line.gramsPerTray * (materials.find(({ code }) => line.materialCode === code)?.costPerKgIdr ?? 0) / 1000;
  const total = Math.round(recipe.reduce((sum, line) => sum + price(line), 0));
  return (
    <section className="panel operation-editor">
      <h2>Resep per loyang</h2>
      <p className="muted">Satu loyang menghasilkan {formatNumber(unitsPerTray)} roti. Isi takaran tiap bahan dalam gram.</p>
      {recipe.length > 0 && <ul className="recipe-lines">
        {recipe.map((line, index) => (
          <li key={index} className="recipe-line">
            <label className="stacked-field"><span className="sr-only">Bahan {index + 1}</span>
              <select value={line.materialCode} onChange={(event) => change(recipe.map((item, position) =>
                position === index ? { ...item, materialCode: event.target.value } : item))}>
                {materials.filter(({ code }) => code === line.materialCode || available.some((item) => item.code === code))
                  .map(({ code, name }) => <option value={code} key={code}>{name}</option>)}
              </select>
            </label>
            <label className="stacked-field"><span className="sr-only">Takaran bahan {index + 1} dalam gram</span>
              <input type="number" min={1} max={1_000_000} step={1} required value={line.gramsPerTray || ""}
                onChange={(event) => change(recipe.map((item, position) =>
                  position === index ? { ...item, gramsPerTray: Number(event.target.value) } : item))} />
            </label>
            <span>{formatMoney(Math.round(price(line)))}</span>
            <button className="button button--outline" type="button" aria-label={`Hapus bahan ${index + 1}`}
              onClick={() => change(recipe.filter((_item, position) => index !== position))}>Hapus</button>
          </li>
        ))}
      </ul>}
      <div className="catalog-filters">
        <button className="button button--outline" type="button" disabled={!available.length || recipe.length >= 40}
          onClick={() => change([...recipe, { materialCode: available[0].code, gramsPerTray: 0 }])}>Tambah baris bahan</button>
        <Link className="button button--outline" to="/persediaan" target="_blank" rel="noopener">Buka persediaan <span className="sr-only">(tab baru)</span></Link>
      </div>
      {recipe.length > 0 && <div className="notice">
        <h3>Perkiraan biaya {formatMoney(total)} per loyang</h3>
        <p>{unitsPerTray > 0 ? `${formatMoney(Math.round(total / unitsPerTray))} per roti. ` : ""}Biaya dicatat dengan harga saat produksi dikonfirmasi.</p>
      </div>}
    </section>
  );
}
