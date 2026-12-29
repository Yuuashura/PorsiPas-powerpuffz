import type { CatalogProduct } from "../../../../shared/catalog";
import { ProductCatalog } from "../../catalog/product-catalog";

const describeUnit = ({ kind, stockUnit, unitsPerTray }: CatalogProduct) =>
  kind === "Olahan" ? `Per ${stockUnit ?? "keping"}` : `${unitsPerTray} roti / loyang`;

export function CatalogPage() {
  return <ProductCatalog title="Produk & resep" description="Kelola foto, nama, jenis, satuan jual, dan resep produk." describeUnit={describeUnit} />;
}
