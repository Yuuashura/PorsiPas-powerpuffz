import type { Product } from "../../shared/contracts";
import { ProductPhoto } from "./product-photo";

export function ProductIdentity({ product }: { product: Product }) {
  return (
    <span className="source-product">
      <ProductPhoto product={product} />
      <span><strong>{product.name}</strong><small>{[product.kind, product.variety].filter(Boolean).join(" · ")}</small></span>
    </span>
  );
}
