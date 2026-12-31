import { Link } from "react-router-dom";
import type { Product } from "../../../shared/contracts";
import { PageHeading } from "../../components/page-heading";
import { PageState, StatePanel } from "../../components/page-state";
import { useApiData } from "../../lib/api";
import { ProductBrowser } from "./product-browser";

/** The products of a shop in either mode. `describeUnit` says how that mode counts one of them. */
export function ProductCatalog<Item extends Product>({ title, description, describeUnit }: {
  title: string; description: string; describeUnit: (product: Item) => string;
}) {
  const { data, error, reload } = useApiData<{ products: Item[] }>("/api/catalog");
  return (
    <>
      <PageHeading title={title} description={description}
        actions={<Link className="button button--primary" to="/produk/tambah">Tambah produk</Link>} />
      {error || !data ? <PageState error={error} retry={reload} />
        : <ProductBrowser products={data.products} describeUnit={describeUnit} />}
    </>
  );
}

export function ProductNotFound() {
  return <StatePanel>Produk tidak ditemukan. <Link to="/produk">Buka katalog</Link></StatePanel>;
}
