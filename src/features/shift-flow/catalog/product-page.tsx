import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { CatalogData } from "../../../../shared/catalog";
import type { Product } from "../../../../shared/contracts";
import { PageHeading } from "../../../components/page-heading";
import { PageState } from "../../../components/page-state";
import { useApiData } from "../../../lib/api";
import { ProductEditor } from "../../catalog/product-editor";

function ProductForm({ product }: { product?: Product }) {
  const [kind, setKind] = useState<Product["kind"]>(product?.kind ?? "Manis");
  return (
    <ProductEditor planning={false} product={product} kind={kind} setKind={setKind}
      description="Nama, jenis, varian, dan foto produk akan mengikuti isian terbaru." />
  );
}

function ProductDetails({ code }: { code?: string }) {
  const { data: catalog, error, reload } = useApiData<CatalogData>("/api/catalog");
  if (!catalog) return <PageState error={error} retry={reload} />;
  const product = catalog.products.find((item) => item.code === code);
  if (code && !product) return <p className="state-panel">Produk tidak ditemukan. <Link to="/produk">Buka katalog</Link></p>;
  return <ProductForm product={product} />;
}

export function ProductPage() {
  const { code } = useParams();
  return (
    <>
      <PageHeading title={code ? "Detail produk" : "Tambah produk"} back={{ to: "/produk", label: "Kembali ke katalog" }}
        description="Atur foto, nama, jenis, dan varian roti." />
      <ProductDetails code={code} />
    </>
  );
}
