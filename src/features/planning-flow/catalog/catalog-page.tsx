import { Link } from "react-router-dom";
import type { PlanningCatalogData } from "../../../../shared/catalog";
import { PageHeading } from "../../../components/page-heading";
import { PageState } from "../../../components/page-state";
import { useApiData } from "../../../lib/api";
import { ProductBrowser } from "../../catalog/product-browser";

export function CatalogPage() {
  const { data, error, reload } = useApiData<PlanningCatalogData>("/api/catalog");
  return (
    <>
      <PageHeading title="Produk & resep" description="Kelola foto, nama, jenis, satuan jual, dan resep produk."
        actions={<Link className="button button--primary" to="/produk/tambah">Tambah produk</Link>} />
      {error || !data ? <PageState error={error} retry={reload} /> : <ProductBrowser products={data.products}
        describeUnit={({ kind, stockUnit, unitsPerTray }) => kind === "Olahan" ? `Per ${stockUnit ?? "keping"}` : `${unitsPerTray} roti / loyang`} />}
    </>
  );
}
