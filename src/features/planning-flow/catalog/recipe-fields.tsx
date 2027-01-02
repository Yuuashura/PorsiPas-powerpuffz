import { Link } from "react-router-dom";
import { MAX_RECIPE_LINES, type RecipeLine } from "../../../../shared/catalog";
import type { PricedMaterial } from "../../../../shared/inventory";
import { MAX_RECORDED_UNIT_COUNT } from "../../../../shared/counts";
import { useConfirmAction } from "../../../components/action-confirmation";
import { useToast } from "../../../components/action-toast";
import { DeleteButton } from "../../../components/delete-button";
import { QuantityField } from "../../../components/quantity-field";
import { SearchSelectField } from "../../../components/search-select";
import { formatMoney, formatNumber } from "../../../lib/format";
import { newRecipeLine, type RecipeDraftLine } from "./product-draft";

function RecipeLineFields({ line, position, choices, change, remove }: {
  line: RecipeDraftLine; position: number; choices: PricedMaterial[]; change: (edit: Partial<RecipeLine>) => void; remove: () => void;
}) {
  return (
    <li className="recipe-line">
      <SearchSelectField label={`Bahan ${position}`} hideLabel emptyLabel="Pilih bahan" placeholder="Cari nama atau kode" value={line.materialCode}
        choices={choices.map(({ code, name, stockGrams }) => ({ value: code, label: `${name} · ${formatNumber(stockGrams)}\u00a0g`, detail: code }))}
        onChange={(materialCode) => change({ materialCode })} />
      <QuantityField label={<span className="sr-only">Takaran bahan {position} dalam gram per loyang</span>} unit="g"
        min={1} max={MAX_RECORDED_UNIT_COUNT} value={line.gramsPerTray || ""}
        onChange={(event) => change({ gramsPerTray: Number(event.target.value) })} />
      <DeleteButton label={`Hapus bahan ${position}`} onClick={remove} />
    </li>
  );
}

export function RecipeCost({ perTrayIdr, perBreadIdr }: { perTrayIdr: number | null; perBreadIdr: number | null }) {
  if (perTrayIdr === null) return null;
  return (
    <div className="notice">
      <h3>Perkiraan biaya bahan {formatMoney(Math.round(perTrayIdr))} per loyang</h3>
      {perBreadIdr !== null && <p>{formatMoney(perBreadIdr)} per roti</p>}
      <p>Biaya aktual dihitung dari pemakaian dan harga bahan saat produksi dikonfirmasi.</p>
    </div>
  );
}

export function RecipeFields({ recipe, materials, missingIngredient, change }: {
  recipe: RecipeDraftLine[]; materials: PricedMaterial[]; missingIngredient: boolean; change: (recipe: RecipeDraftLine[]) => void;
}) {
  const confirm = useConfirmAction();
  const showToast = useToast();
  const unused = materials.filter(({ code }) => !recipe.some((line) => line.materialCode === code));

  async function remove({ id, materialCode }: RecipeDraftLine) {
    const material = materials.find(({ code }) => code === materialCode);
    if (!await confirm({
      title: material ? `Hapus ${material.name} dari resep?` : "Hapus baris bahan ini?",
      description: "Simpan produk untuk menerapkan perubahan pada resep.",
      confirmLabel: "Hapus baris",
      destructive: true,
    })) return;
    change(recipe.filter((line) => line.id !== id));
    showToast("info", "Baris bahan dihapus dari formulir. Pilih Simpan produk untuk menyimpan perubahan.");
  }

  return (
    <>
      <p className="muted">Pilih bahan dari persediaan dan isi gram yang dipakai untuk satu loyang.
        PorsiPas mengalikan takaran ini dengan jumlah loyang untuk mengecek kebutuhan bahan.</p>
      {materials.length === 0 && <p className="notice">Belum ada bahan baku. Daftarkan bahan di Persediaan sebelum menyusun resep.</p>}
      {recipe.length > 0 && <ul>
        {recipe.map((line, index) => (
          <RecipeLineFields key={line.id} line={line} position={index + 1} remove={() => void remove(line)}
            choices={materials.filter((material) => material.code === line.materialCode || unused.includes(material))}
            change={(edit) => change(recipe.map((item) => item.id === line.id ? { ...item, ...edit } : item))} />
        ))}
      </ul>}
      <div className="button-row">
        <button className="button button--outline" type="button"
          disabled={!unused.length || missingIngredient || recipe.length >= MAX_RECIPE_LINES}
          onClick={() => change([...recipe, newRecipeLine()])}>Tambah baris bahan</button>
        <Link className="button button--outline" to="/persediaan" target="_blank">Buka persediaan<span className="sr-only"> (tab baru)</span></Link>
      </div>
    </>
  );
}
