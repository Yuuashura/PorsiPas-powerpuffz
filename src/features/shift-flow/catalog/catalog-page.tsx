import type { Product } from "../../../../shared/contracts";
import { ProductCatalog } from "../../catalog/product-catalog";

const describeUnit = ({ kind }: Product) => kind === "Olahan" ? "Bungkus" : "Buah";

export function CatalogPage() {
  return <ProductCatalog title="Produk" description="Kelola foto, nama, dan jenis roti." describeUnit={describeUnit} />;
}
