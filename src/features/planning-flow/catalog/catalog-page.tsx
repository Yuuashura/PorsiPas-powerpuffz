import { useState } from "react";
import { Link } from "react-router-dom";
import { productKinds, type PlanningCatalogData } from "../../../../shared/catalog";
import { PageState } from "../../../components/page-state";
import { ProductCard } from "../../../components/product-card";
import { useApiData } from "../../../lib/api";

export function CatalogPage() {
  const { data, error, reload } = useApiData<PlanningCatalogData>("/api/catalog");
  const [kind, setKind] = useState("Semua produk");
  const [query, setQuery] = useState("");
  const keyword = query.trim().toLocaleLowerCase("id-ID");
  const products = data?.products.filter((product) =>
    (kind === "Semua produk" || product.kind === kind)
    && [product.name, product.code].some((value) => value.toLocaleLowerCase("id-ID").includes(keyword)));
  return (
    <>
      <header className="page-heading">
        <div><h1>Produk &amp; resep</h1><p>Kelola foto, nama, jenis, satuan jual, dan resep produk.</p></div>
        <Link className="button button--primary" to="/produk/tambah">Tambah produk</Link>
      </header>
      <div className="catalog-toolbar">
        <div className="catalog-filters" role="group" aria-label="Jenis roti">
          {["Semua produk", ...productKinds].map((name) => <button className="button button--outline" type="button"
            aria-pressed={kind === name} key={name} onClick={() => setKind(name)}>{name}</button>)}
        </div>
        <label className="stacked-field"><span className="sr-only">Cari nama atau kode produk</span>
          <input type="search" placeholder="Cari nama atau kode produk" value={query} onChange={(event) => setQuery(event.target.value)} />
        </label>
      </div>
      {error || !products ? <PageState error={error} retry={reload} /> : products.length ? (
        <div className="catalog-grid">
          {products.map((product) => <ProductCard key={product.code} product={product}>
            <div className="catalog-card__meta"><strong>{product.code}</strong>
              <span>{product.kind === "Olahan" ? `Per ${product.stockUnit ?? "keping"}` : `${product.unitsPerTray} roti / loyang`}</span>
            </div>
          </ProductCard>)}
        </div>
      ) : <p className="state-panel">Tidak ada produk yang sesuai.</p>}
    </>
  );
}
