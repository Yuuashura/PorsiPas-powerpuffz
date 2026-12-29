import { useState } from "react";
import { Link } from "react-router-dom";
import { productKinds, type CatalogData } from "../../../../shared/catalog";
import { PageHeading } from "../../../components/page-heading";
import { PageState } from "../../../components/page-state";
import { ProductCard } from "../../../components/product-card";
import { useApiData } from "../../../lib/api";

export function CatalogPage() {
  const { data: catalog, error, reload } = useApiData<CatalogData>("/api/catalog");
  const [selectedKind, setSelectedKind] = useState("Semua produk");
  const [searchInput, setSearchInput] = useState("");
  const keyword = searchInput.trim().toLocaleLowerCase("id-ID");
  const matchingProducts = catalog?.products.filter((product) =>
    (selectedKind === "Semua produk" || product.kind === selectedKind)
    && [product.name, product.code].some((value) => value.toLocaleLowerCase("id-ID").includes(keyword)));
  return (
    <>
      <PageHeading title="Produk" description="Kelola foto, nama, dan jenis roti."
        actions={<Link className="button button--primary" to="/produk/tambah">Tambah produk</Link>} />
      <div className="catalog-toolbar">
        <div className="catalog-filters" role="group" aria-label="Jenis roti">
          {["Semua produk", ...productKinds].map((name) => <button className="button button--outline" type="button"
            aria-pressed={selectedKind === name} key={name} onClick={() => setSelectedKind(name)}>{name}</button>)}
        </div>
        <label className="stacked-field"><span className="sr-only">Cari nama atau kode produk</span>
          <input type="search" placeholder="Cari nama atau kode produk" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
        </label>
      </div>
      {error || !matchingProducts ? <PageState error={error} retry={reload} /> : matchingProducts.length ? (
        <div className="catalog-grid">
          {matchingProducts.map((product) => <ProductCard key={product.code} product={product}>
            <div className="catalog-card__meta">
              <strong>{product.code}</strong><span>{product.kind === "Olahan" ? "Bungkus" : "Buah"}</span>
            </div>
          </ProductCard>)}
        </div>
      ) : <p className="state-panel">Tidak ada produk yang sesuai.</p>}
    </>
  );
}
