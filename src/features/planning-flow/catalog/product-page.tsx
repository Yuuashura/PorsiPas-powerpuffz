import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { MAX_UNITS_PER_TRAY, type PlanningCatalogData, type CatalogProduct } from "../../../../shared/catalog";
import type { Product } from "../../../../shared/contracts";
import { MAX_COST_IDR } from "../../../../shared/inventory";
import { MAX_RECORDED_UNIT_COUNT } from "../../../../shared/counts";
import { processedStockUnits } from "../../../../shared/processed-stock";
import { SelectField } from "../../../components/form-field";
import { OutdatedNotice, PageState } from "../../../components/page-state";
import { PageHeading } from "../../../components/page-heading";
import { QuantityField } from "../../../components/quantity-field";
import { useApiData } from "../../../lib/api";
import { useStockRefresh } from "../../../lib/stock-refresh";
import { ProductNotFound } from "../../catalog/product-catalog";
import { ProductEditor } from "../../catalog/product-editor";
import { assessRecipe, initialRecipe, planningProductInput } from "./product-draft";
import { RecipeCost, RecipeFields } from "./recipe-fields";

function ProcessedStockFields({ product }: { product?: CatalogProduct }) {
  return (
    <section className="panel form-stack">
      <h2>Stok olahan</h2>
      <SelectField label="Satuan stok olahan" name="stockUnit" required defaultValue={product?.stockUnit ?? ""}>
        <option value="" disabled>Pilih satuan</option>
        {processedStockUnits.map((unit) => <option key={unit}>{unit}</option>)}
      </SelectField>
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
    <section className="panel form-stack">
      <h2>Stok awal</h2>
      <QuantityField label="Jumlah roti yang sudah ada" name="openingUnits" max={MAX_RECORDED_UNIT_COUNT}
        hint="Hanya bisa diisi saat produk dibuat. Isi 0 jika belum ada rotinya."
        value={stock.units} onChange={(event) => change({ ...stock, units: event.target.value })} />
      {Number(stock.units) > 0 && <QuantityField label="Biaya bahan per roti stok awal (Rp, opsional)" name="openingCost"
        max={MAX_COST_IDR} required={false} value={stock.costIdr ?? costPerBreadIdr ?? ""}
        onChange={(event) => change({ ...stock, costIdr: event.target.value })}
        hint="Dipakai untuk menghitung biaya jika roti dari stok awal dibuang. Isian mengikuti estimasi resep jika tersedia dan bisa dikoreksi." />}
    </section>
  );
}

function ProductForm({ product, materials }: { product?: CatalogProduct; materials: PlanningCatalogData["materials"] }) {
  const [kind, setKind] = useState<Product["kind"]>(product?.kind ?? "Manis");
  const [draft, setDraft] = useState(() => initialRecipe(product));
  const [openingStock, setOpeningStock] = useState<OpeningStock>({ units: "0", costIdr: null });
  // The page reads the product again whenever someone returns to it, but this form still holds the one it was opened with.
  const [version] = useState(product?.version);
  const baked = kind !== "Olahan";
  const { costPerTrayIdr, costPerBreadIdr, missingIngredient } = assessRecipe(draft, materials);
  return (
    <ProductEditor planning product={product} kind={kind} setKind={setKind}
      description={baked ? "Identitas produk dan resep akan mengikuti isian terbaru." : "Detail produk olahan akan mengikuti isian terbaru."}
      configure={(identity, fields) => ({ ...planningProductInput(identity, draft, fields, !product), version })}>
      <div className="operation-flow">
        {baked ? (
          <section className="panel form-stack">
            <h2>Resep per loyang</h2>
            <QuantityField label="Jumlah roti yang dihasilkan per loyang" min={1} max={MAX_UNITS_PER_TRAY}
              value={draft.trayYield} onChange={(event) => setDraft({ ...draft, trayYield: event.target.value })} />
            <RecipeFields recipe={draft.recipe} materials={materials} missingIngredient={missingIngredient}
              change={(recipe) => setDraft({ ...draft, recipe })} />
            <RecipeCost perTrayIdr={costPerTrayIdr} perBreadIdr={costPerBreadIdr} />
          </section>
        ) : <ProcessedStockFields product={product} />}
        {!product && baked && <OpeningStockFields stock={openingStock} change={setOpeningStock} costPerBreadIdr={costPerBreadIdr} />}
      </div>
    </ProductEditor>
  );
}

function ProductDetails({ code }: { code?: string }) {
  const { data: catalog, error, reload } = useApiData<PlanningCatalogData>("/api/catalog");
  useStockRefresh(reload);
  if (!catalog) return <PageState error={error} retry={reload} />;
  const product = catalog.products.find((item) => item.code === code);
  if (code && !product) return <ProductNotFound />;
  return (
    <>
      <OutdatedNotice error={error} retry={reload} />
      <ProductForm product={product} materials={catalog.materials} />
    </>
  );
}

export function ProductPage() {
  const { code } = useParams();
  return (
    <>
      <PageHeading title={code ? "Detail produk dan resep" : "Tambah produk"} back={{ to: "/produk", label: "Kembali ke katalog" }}
        description="Atur identitas roti, foto, hasil per loyang, dan komposisi bahan." />
      <ProductDetails code={code} />
    </>
  );
}
