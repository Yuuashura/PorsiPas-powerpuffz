import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { CatalogData } from "../../../../shared/catalog";
import type { Product } from "../../../../shared/contracts";
import { PageHeading } from "../../../components/page-heading";
import { PageState } from "../../../components/page-state";
import { useApiData } from "../../../lib/api";
import { ProductEditor } from "../../catalog/product-editor";

function ProductForm({ product, onSaved }: { product?: Product; onSaved: () => void }) {
  const [kind, setKind] = useState<Product["kind"]>(product?.kind ?? "Manis");
  return (
    <ProductEditor planning={false} product={product} kind={kind} setKind={setKind} onSaved={onSaved}
      description="Nama, jenis, varian, dan foto produk akan mengikuti isian terbaru." />
  );
}

export function ProductPage({ onSaved }: { onSaved: () => void }) {
  const { code } = useParams();
  return <ProductDetails key={code ?? "new"} code={code} onSaved={onSaved} />;
}

function ProductDetails({ code, onSaved }: { code?: string; onSaved: () => void }) {
  const { data: catalog, error, reload } = useApiData<CatalogData>("/api/catalog");
  const product = catalog?.products.find((item) => item.code === code);
  return (
    <>
      <PageHeading title={code ? "Detail produk" : "Tambah produk"} back={{ to: "/produk", label: "Kembali ke katalog" }}
        description="Atur foto, nama, jenis, dan varian roti." />
      {error || !catalog ? <PageState error={error} retry={reload} /> : code && !product
        ? <p className="state-panel">Produk tidak ditemukan. <Link to="/produk">Buka katalog</Link></p>
        : <ProductForm product={product} onSaved={onSaved} />}
    </>
  );
}
