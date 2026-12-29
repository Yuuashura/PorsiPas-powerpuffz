import type { CSSProperties } from "react";
import type { Product } from "../../shared/contracts";
import breadAtlas from "../assets/roti-unyil-atlas.webp";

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

/** The name of the bread always stands beside its photo, so the photo stays silent for screen readers. */
export function ProductPhoto({ product: { photoUrl, photoIndex } }: { product: Pick<Product, "photoUrl" | "photoIndex"> }) {
  if (photoUrl) return <span className="product-photo"><img className="uploaded-photo" src={photoUrl} alt="" /></span>;
  if (photoIndex !== null) return <AtlasPhoto index={photoIndex} alt="" />;
  return (
    <span className="product-photo photo-placeholder" aria-hidden="true">
      <svg viewBox="0 0 24 24">
        <path d="M5 11.5C3 10.5 3 6 7.5 6h9C21 6 21 10.5 19 11.5V18a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1zM9.5 6.5 8.5 9M14 6.5 13 9" />
      </svg>
    </span>
  );
}
