import { useState } from "react";
import { MAX_RECORDED_UNIT_COUNT } from "../../../../shared/counts";
import { getCarriedStockUnits, type ShiftProduct } from "../../../../shared/shifts";
import { ProductIdentity } from "../../../components/product-identity";
import { QuantityField } from "../../../components/quantity-field";
import { formatNumber } from "../../../lib/format";

export function stockCountFieldNames(productCode: string) {
  return { physical: `stock-${productCode}`, drying: `dry-${productCode}` };
}

export function StockCountRow({ item, isDayClosing }: { item: ShiftProduct; isDayClosing: boolean }) {
  const { product, latestStock } = item;
  const fieldNames = stockCountFieldNames(product.code);
  const [physicalUnitsInput, setPhysicalUnitsInput] = useState("");
  const [dryingUnitsInput, setDryingUnitsInput] = useState("0");
  const physicalUnits = Number(physicalUnitsInput);
  const carriedUnits = getCarriedStockUnits(physicalUnits, Number(dryingUnitsInput));
  const dryingProblem = () => physicalUnitsInput !== "" && carriedUnits < 0
    ? `Tidak boleh melebihi stok fisik ${formatNumber(physicalUnits)} buah.` : "";

  return (
    <fieldset className="shift-count">
      <legend className="sr-only">{product.name}</legend>
      <div className="shift-count__product">
        <ProductIdentity product={product} />
        {latestStock && <small className="muted">Serah terima sebelumnya {formatNumber(latestStock.carriedUnits)} buah</small>}
      </div>
      <QuantityField label="Stok fisik" aria-label={`Stok fisik ${product.name}`} name={fieldNames.physical}
        max={MAX_RECORDED_UNIT_COUNT} value={physicalUnitsInput} onChange={(event) => setPhysicalUnitsInput(event.target.value)} />
      {isDayClosing ? <span className="shift-count__result">Masuk olahan<br /><strong>{physicalUnitsInput === "" ? "—" : `${formatNumber(physicalUnits)} buah`}</strong></span>
        : <>
          <QuantityField label="Masuk olahan" aria-label={`Masuk olahan ${product.name}`} name={fieldNames.drying}
            max={MAX_RECORDED_UNIT_COUNT} rule={dryingProblem} value={dryingUnitsInput} onChange={(event) => setDryingUnitsInput(event.target.value)} />
          <span className="shift-count__result">Diteruskan<br /><strong>{physicalUnitsInput === "" || carriedUnits < 0 ? "—" : `${formatNumber(carriedUnits)} buah`}</strong></span>
        </>}
    </fieldset>
  );
}
