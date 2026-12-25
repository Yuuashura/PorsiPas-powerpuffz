import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import type { Product } from "../../shared/contracts";
import { ProductPhoto } from "./product-photo";

export function ProductCard({ product, heading: Heading = "h2", children }: {
  product: Product; heading?: "h2" | "h3"; children: ReactNode;
}) {
  return (
    <Link className="product-card catalog-card" to={`/produk/${product.code}`}>
      <ProductPhoto product={product} />
      <div className="product-card__body">
        <Heading>{product.name}</Heading>
        <p className="muted product-kind">{[product.kind, product.variety].filter(Boolean).join(" · ")}</p>
        {children}
      </div>
    </Link>
  );
}
