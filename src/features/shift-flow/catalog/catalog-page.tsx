import { Link } from "react-router-dom";
import type { CatalogData } from "../../../../shared/catalog";
import { PageHeading } from "../../../components/page-heading";
import { PageState } from "../../../components/page-state";
import { useApiData } from "../../../lib/api";
import { ProductBrowser } from "../../catalog/product-browser";

export function CatalogPage() {
  const { data, error, reload } = useApiData<CatalogData>("/api/catalog");
  return (
    <>
      <PageHeading title="Produk" description="Kelola foto, nama, dan jenis roti."
        actions={<Link className="button button--primary" to="/produk/tambah">Tambah produk</Link>} />
      {error || !data ? <PageState error={error} retry={reload} />
        : <ProductBrowser products={data.products} describeUnit={({ kind }) => kind === "Olahan" ? "Bungkus" : "Buah"} />}
    </>
  );
}
