import type { Product } from "../../shared/contracts";
import { ProductIdentity } from "./product-identity";
import { SelectionButton } from "./selection-button";

export function ProductPicker({ product, selected, onSelect }: {
  product: Product; selected: boolean; onSelect: (productCode: string) => void;
}) {
  return (
    <SelectionButton selected={selected} label={product.name} onSelect={() => onSelect(product.code)}>
      <ProductIdentity product={product} />
    </SelectionButton>
  );
}
