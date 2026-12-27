import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  catalogCode, estimateRecipeCostIdr, MAX_UNITS_PER_TRAY, normalizeCatalogCode, processedStockUnits, productKinds,
  type PlanningCatalogData, type CatalogProduct, type PlanningProductInput, type RecipeLine,
} from "../../../../shared/catalog";
import type { Product } from "../../../../shared/contracts";
import { MAX_STOCK_GRAMS } from "../../../../shared/inventory";
import { MAX_OPERATION_UNITS } from "../../../../shared/operations";
import { useConfirmAction } from "../../../components/action-confirmation";
import { PageState } from "../../../components/page-state";
import { PageHeading } from "../../../components/page-heading";
import { ProductPhoto } from "../../../components/product-photo";
import { QuantityField, QuantityInput } from "../../../components/quantity-field";
import { useApiData } from "../../../lib/api";
import { useMaterialStockRefresh } from "../../../lib/material-stock-change";
import { preparePhoto } from "../../../lib/prepare-photo";
import { useJsonAction } from "../../../lib/use-json-action";
import { RecipeFields } from "./recipe-fields";

function ProductForm({ product, materials, onSaved }: {
  product?: CatalogProduct; materials: PlanningCatalogData["materials"]; onSaved: () => void;
}) {
  const navigate = useNavigate();
  const confirm = useConfirmAction();
  const { send, sending, error } = useJsonAction();
  const [kind, setKind] = useState<Product["kind"]>(product?.kind ?? "Manis");
  const [trayYield, setTrayYield] = useState(String(product?.unitsPerTray ?? 12));
  const [recipe, setRecipe] = useState<RecipeLine[]>(product?.recipe ?? []);
  const [photo, setPhoto] = useState<string>();
  const [photoError, setPhotoError] = useState("");
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [openingUnits, setOpeningUnits] = useState("0");
  const [openingCost, setOpeningCost] = useState<string | null>(null);
  const baked = kind !== "Olahan";
  const unitsPerTray = Number(trayYield);
  const costPerTrayIdr = estimateRecipeCostIdr(recipe, materials);
  const costPerBreadIdr = costPerTrayIdr !== null && unitsPerTray > 0 ? Math.round(costPerTrayIdr / unitsPerTray) : null;
  return (
    <form className="operation-flow" onSubmit={async (event) => {
      event.preventDefault();
      if (processingPhoto) return;
      const fields = new FormData(event.currentTarget);
      const code = product?.code ?? normalizeCatalogCode(fields.get("code"));
      const cost = fields.get("openingCost");
      const input: PlanningProductInput = {
        code, name: String(fields.get("name")), variety: String(fields.get("variety")),
        kind, unitsPerTray: baked ? unitsPerTray : 1, recipe: baked ? recipe : [],
        photoData: photo, openingUnits: product || !baked ? 0 : Number(openingUnits),
        openingCostIdr: typeof cost === "string" && cost !== "" ? Number(cost) : null,
        stockUnit: processedStockUnits.find((unit) => unit === fields.get("stockUnit")) ?? null,
      };
      const path = product ? `/api/catalog/${product.code}` : "/api/catalog";
      if (product && !await confirm({
        title: `Simpan perubahan ${product.name}?`,
        description: baked ? "Identitas produk dan resep akan mengikuti isian terbaru." : "Detail produk olahan akan mengikuti isian terbaru.",
        confirmLabel: "Simpan perubahan",
      })) return;
      if (await send<{ code: string }>(path, input, product ? "PUT" : "POST")) {
        onSaved();
        navigate(product ? "/produk" : `/produk/${code}`, {
          state: { successMessage: `${input.name} ${product ? "diperbarui" : "ditambahkan"}.` },
        });
      }
    }}>
      <div className="two-column-layout product-setup-layout">
        <section className="panel operation-editor">
          <h2>Identitas produk</h2>
          <div className="product-form-photo">
            <ProductPhoto product={{
              name: product?.name ?? "Foto produk baru", code: product?.code ?? "", kind, variety: "",
              photoIndex: product?.photoIndex ?? null, photoData: photo ?? product?.photoData,
            }} />
            <label className="stacked-field">{product ? "Ganti foto (JPG atau PNG)" : "Pilih foto (JPG atau PNG)"}
              <input type="file" accept="image/jpeg,image/png" disabled={processingPhoto} onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) return;
                setPhotoError("");
                setProcessingPhoto(true);
                try { setPhoto(await preparePhoto(file)); } catch (failure) {
                  setPhotoError(failure instanceof Error ? failure.message : "Foto belum dapat dibaca.");
                } finally { setProcessingPhoto(false); }
              }} />
            </label>
          </div>
          {photoError && <p className="notice notice--error" role="alert">{photoError}</p>}
          <div className="stage-counts">
            <label className="stacked-field">Nama produk<input name="name" required maxLength={80} defaultValue={product?.name} /></label>
            <label className="stacked-field">Kode produk<input name="code" required readOnly={Boolean(product)}
              pattern={catalogCode.source} maxLength={20} defaultValue={product?.code} placeholder="UNY-PDN" /></label>
          </div>
          <div className="stage-counts">
            <label className="stacked-field">Jenis produk
              <select value={kind} onChange={(event) => {
                const next = productKinds.find((item) => item === event.target.value);
                if (next) setKind(next);
              }}>
                {productKinds.filter((value) => !product || (product.kind === "Olahan") === (value === "Olahan"))
                  .map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <label className="stacked-field">Varian rasa atau isian (opsional)
              <input name="variety" maxLength={100} defaultValue={product?.variety} placeholder="Misalnya isi cokelat" />
            </label>
          </div>
        </section>
        <div className="operation-flow">
          {baked ? (
            <section className="panel operation-editor">
              <h2>Resep per loyang</h2>
              <QuantityField label="Jumlah roti yang dihasilkan per loyang" min={1} max={MAX_UNITS_PER_TRAY}
                value={trayYield} onChange={(event) => setTrayYield(event.target.value)} />
              <RecipeFields recipe={recipe} materials={materials} costPerTrayIdr={costPerTrayIdr}
                costPerBreadIdr={costPerBreadIdr} change={setRecipe} />
            </section>
          ) : (
            <section className="panel operation-editor">
              <h2>Stok olahan</h2>
              <label className="stacked-field">Satuan stok olahan
                <select name="stockUnit" required defaultValue={product?.stockUnit ?? ""}>
                  <option value="" disabled>Pilih satuan</option>
                  {processedStockUnits.map((unit) => <option key={unit}>{unit}</option>)}
                </select>
              </label>
              <p className="muted">Stok bertambah saat hasil pengolahan dikonfirmasi.</p>
              <Link className="button button--outline" to="/roti-kering">Buka pengolahan</Link>
            </section>
          )}
          {!product && baked && (
            <section className="panel operation-editor">
              <h2>Stok awal</h2>
              <QuantityField label="Jumlah roti yang sudah ada" name="openingUnits" max={MAX_OPERATION_UNITS}
                value={openingUnits} onChange={(event) => setOpeningUnits(event.target.value)} />
              {Number(openingUnits) > 0 && <>
                <label className="stacked-field">Biaya bahan per roti stok awal (Rp, opsional)
                  <QuantityInput name="openingCost" max={MAX_STOCK_GRAMS} aria-describedby="opening-cost-help"
                    value={openingCost ?? costPerBreadIdr ?? ""} onChange={(event) => setOpeningCost(event.target.value)} />
                </label>
                <p id="opening-cost-help" className="muted">Dipakai untuk menghitung biaya jika roti dari stok awal dibuang.
                  Isian mengikuti estimasi resep jika tersedia dan bisa dikoreksi.</p>
              </>}
            </section>
          )}
        </div>
      </div>
      {error && <p className="notice notice--error" role="alert">{error}</p>}
      <div className="closing-footer operation-footer">
        <Link className="button button--outline" to="/produk">Kembali ke katalog</Link>
        <button className="button button--primary" type="submit"
          disabled={sending || processingPhoto || (baked && recipe.some(({ materialCode }) => !materialCode))}>
          {sending ? "Menyimpan…" : "Simpan produk"}
        </button>
      </div>
    </form>
  );
}

export function ProductPage({ onSaved }: { onSaved: () => void }) {
  const { code } = useParams();
  return <ProductDetails key={code ?? "new"} code={code} onSaved={onSaved} />;
}

function ProductDetails({ code, onSaved }: { code?: string; onSaved: () => void }) {
  const { data, error, reload } = useApiData<PlanningCatalogData>("/api/catalog");
  useMaterialStockRefresh(reload);
  const product = data?.products.find((item) => item.code === code);
  return (
    <>
      <PageHeading title={code ? "Detail produk dan resep" : "Tambah produk"}
        description="Atur identitas roti, foto, hasil per loyang, dan komposisi bahan." />
      {error || !data ? <PageState error={error} retry={reload} /> : code && !product
        ? <p className="state-panel">Produk tidak ditemukan. <Link to="/produk">Buka katalog</Link></p>
        : <ProductForm product={product} materials={data.materials} onSaved={onSaved} />}
    </>
  );
}
