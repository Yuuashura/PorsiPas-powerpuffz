import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { MAX_UNITS_PER_TRAY, type PlanningCatalogData, type CatalogProduct } from "../../../../shared/catalog";
import type { Product } from "../../../../shared/contracts";
import { MAX_STOCK_GRAMS } from "../../../../shared/inventory";
import { MAX_OPERATION_UNITS } from "../../../../shared/operations";
import { processedStockUnits } from "../../../../shared/processed-stock";
import { PageState } from "../../../components/page-state";
import { PageHeading } from "../../../components/page-heading";
import { QuantityField, QuantityInput } from "../../../components/quantity-field";
import { useApiData } from "../../../lib/api";
import { useMaterialStockRefresh } from "../../../lib/material-stock-change";
import { ProductEditor } from "../../catalog/product-editor";
import { assessRecipe, initialRecipe, planningProductInput } from "./product-draft";
import { RecipeFields } from "./recipe-fields";

function ProcessedStockFields({ product }: { product?: CatalogProduct }) {
  return (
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
  );
}

type OpeningStock = { units: string; costIdr: string | null };

function OpeningStockFields({ stock, change, costPerBreadIdr }: {
  stock: OpeningStock; change: (stock: OpeningStock) => void; costPerBreadIdr: number | null;
}) {
  return (
    <section className="panel operation-editor">
      <h2>Stok awal</h2>
      <QuantityField label="Jumlah roti yang sudah ada" name="openingUnits" max={MAX_OPERATION_UNITS}
        value={stock.units} onChange={(event) => change({ ...stock, units: event.target.value })} />
      {Number(stock.units) > 0 && <>
        <label className="stacked-field">Biaya bahan per roti stok awal (Rp, opsional)
          <QuantityInput name="openingCost" max={MAX_STOCK_GRAMS} aria-describedby="opening-cost-help"
            value={stock.costIdr ?? costPerBreadIdr ?? ""} onChange={(event) => change({ ...stock, costIdr: event.target.value })} />
        </label>
        <p id="opening-cost-help" className="muted">Dipakai untuk menghitung biaya jika roti dari stok awal dibuang.
          Isian mengikuti estimasi resep jika tersedia dan bisa dikoreksi.</p>
      </>}
    </section>
  );
}

function ProductForm({ product, materials, onSaved }: {
  product?: CatalogProduct; materials: PlanningCatalogData["materials"]; onSaved: () => void;
}) {
  const [kind, setKind] = useState<Product["kind"]>(product?.kind ?? "Manis");
  const [draft, setDraft] = useState(() => initialRecipe(product));
  const [openingStock, setOpeningStock] = useState<OpeningStock>({ units: "0", costIdr: null });
  const baked = kind !== "Olahan";
  const { costPerTrayIdr, costPerBreadIdr, missingIngredient } = assessRecipe(draft, materials);
  return (
    <ProductEditor planning product={product} kind={kind} setKind={setKind} onSaved={onSaved}
      disabled={baked && missingIngredient}
      description={baked ? "Identitas produk dan resep akan mengikuti isian terbaru." : "Detail produk olahan akan mengikuti isian terbaru."}
      configure={(identity, fields) => planningProductInput(identity, draft, fields, !product)}>
      <div className="operation-flow">
        {baked ? (
          <section className="panel operation-editor">
            <h2>Resep per loyang</h2>
            <QuantityField label="Jumlah roti yang dihasilkan per loyang" min={1} max={MAX_UNITS_PER_TRAY}
              value={draft.trayYield} onChange={(event) => setDraft({ ...draft, trayYield: event.target.value })} />
            <RecipeFields recipe={draft.recipe} materials={materials} costPerTrayIdr={costPerTrayIdr}
              costPerBreadIdr={costPerBreadIdr} change={recipe => setDraft({ ...draft, recipe })} />
          </section>
        ) : <ProcessedStockFields product={product} />}
        {!product && baked && <OpeningStockFields stock={openingStock} change={setOpeningStock} costPerBreadIdr={costPerBreadIdr} />}
      </div>
    </ProductEditor>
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
