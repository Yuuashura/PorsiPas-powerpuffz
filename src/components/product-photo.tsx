import type { CSSProperties } from "react";
import type { Product } from "../../shared/contracts";
import breadAtlas from "../../design/assets/roti-unyil-atlas.webp";

/** One of the six breads on the shared photo sheet, which has three columns and two rows. */
export function AtlasPhoto({ index, alt, priority }: { index: number; alt: string; priority?: boolean }) {
  const column = index % 3;
  const row = Math.floor(index / 3);
  const position = { "--photo-x": `${-column * 100}%`, "--photo-y": `${-25 - row * 50}%` } as CSSProperties;
  return (
    <span className="product-photo" style={position}>
      <img src={breadAtlas} alt={alt} width={1536} height={1024} fetchPriority={priority ? "high" : undefined} />
    </span>
  );
}

export function ProductPhoto({ product }: { product: Product }) {
  if (product.photoData) return <span className="product-photo">
    <img className="uploaded-photo" src={product.photoData} alt={product.name} />
  </span>;
  if (product.photoIndex === null) return <span className="product-photo photo-placeholder">Foto belum tersedia</span>;
  return <AtlasPhoto index={product.photoIndex} alt={`Foto ${product.name}`} />;
}
