import type { CSSProperties } from "react";
import type { Product } from "../../shared/contracts";
import breadAtlas from "../../design/assets/roti-unyil-atlas.png";

export function ProductPhoto({ product }: { product: Product }) {
  if (product.photoData) return <span className="product-photo">
    <img className="uploaded-photo" src={product.photoData} alt={product.name} />
  </span>;
  if (product.photoIndex === null) return <span className="product-photo photo-placeholder">Foto belum tersedia</span>;
  const column = product.photoIndex % 3;
  const row = Math.floor(product.photoIndex / 3);
  const position = { "--photo-x": `${-column * 100}%`, "--photo-y": `${-25 - row * 50}%` } as CSSProperties;
  return (
    <span className="product-photo" style={position}>
      <img src={breadAtlas} alt={`Foto ${product.name}`} width={1536} height={1024} />
    </span>
  );
}
