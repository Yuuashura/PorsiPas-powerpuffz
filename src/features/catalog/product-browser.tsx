import { productKinds } from "../../../shared/catalog";
import type { Product } from "../../../shared/contracts";
import { ListFilter, useListFilter } from "../../components/list-filter";
import { ListMotion } from "../../components/list-motion";
import { StatePanel } from "../../components/page-state";
import { ProductCard } from "../../components/product-card";
import { SearchField, useSearchText } from "../../components/search-field";
import { changeList } from "../../lib/list-change";
import { matchesSearch } from "../../lib/search";

const kinds = productKinds.map((kind) => ({ kind, label: kind }));

/** The catalog of both modes. `describeUnit` says how a product is counted there. */
export function ProductBrowser<Item extends Product>({ products, describeUnit }: { products: Item[]; describeUnit: (product: Item) => string }) {
  const filter = useListFilter("jenis", kinds, changeList);
  const query = useSearchText();
  const found = products.filter(({ kind, name, code }) => (!filter.shown || kind === filter.shown) && matchesSearch(query, name, code));

  if (products.length === 0) return <StatePanel>Belum ada produk. Pilih Tambah produk untuk mendaftarkan roti pertama.</StatePanel>;
  return (
    <>
      <div className="catalog-toolbar">
        <SearchField label="Cari produk" placeholder="Nama atau kode" />
        <ListFilter label="Jenis roti" filter={filter} />
      </div>
      {/* The grid stays while it is empty, because entries only fade out of a list that is still there. */}
      <div className="catalog-grid">
        {found.map((product) => <ListMotion key={product.code}>
          <ProductCard product={product}>
            <div className="catalog-card__meta"><strong>{product.code}</strong><span>{describeUnit(product)}</span></div>
          </ProductCard>
        </ListMotion>)}
      </div>
      {found.length === 0 && <ListMotion><StatePanel>Tidak ada produk yang cocok. Coba nama lain atau pilih Semua.</StatePanel></ListMotion>}
    </>
  );
}
