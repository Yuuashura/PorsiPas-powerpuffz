import { useState } from "react";
import { MAX_BREAD_COUNT, type ProductionProduct } from "../../../shared/shifts";
import { ProductIdentity } from "../../components/product-identity";
import { formatNumber } from "../../lib/format";

export function StockCountRow({ item, closing }: { item: ProductionProduct; closing: boolean }) {
  const { product, latestStock } = item;
  const [physical, setPhysical] = useState("");
  const [drying, setDrying] = useState("0");
  const carry = Number(physical) - Number(drying);

  return (
    <fieldset className="shift-count">
      <legend className="sr-only">{product.name}</legend>
      <div className="shift-count__product">
        <ProductIdentity product={product} />
        {latestStock && <small className="muted">Serah terima sebelumnya {formatNumber(latestStock.carriedUnits)} buah</small>}
      </div>
      <label className="stacked-field">Stok fisik
        <input aria-label={`Stok fisik ${product.name}`} name={`stock-${product.code}`} type="number" inputMode="numeric"
          required min={0} max={MAX_BREAD_COUNT} step={1} value={physical} onChange={(event) => setPhysical(event.target.value)} />
      </label>
      {closing ? <span className="shift-count__result">Masuk olahan<br /><strong>{physical === "" ? "—" : `${formatNumber(Number(physical))} buah`}</strong></span>
        : <>
          <label className="stacked-field">Masuk olahan
            <input aria-label={`Masuk olahan ${product.name}`} name={`dry-${product.code}`} type="number" inputMode="numeric"
              required min={0} max={Number(physical)} step={1} value={drying} onChange={(event) => setDrying(event.target.value)} />
          </label>
          <span className="shift-count__result">Diteruskan<br /><strong>{physical === "" || carry < 0 ? "—" : `${formatNumber(carry)} buah`}</strong></span>
        </>}
    </fieldset>
  );
}
