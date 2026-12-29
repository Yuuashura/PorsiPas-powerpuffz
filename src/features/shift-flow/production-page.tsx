import { useState } from "react";
import { Link } from "react-router-dom";
import { MAX_RECORDED_UNIT_COUNT } from "../../../shared/counts";
import type { ProductionDashboard, ShiftProduct } from "../../../shared/shifts";
import { shiftStatus } from "./shift-status";
import { useToast } from "../../components/action-toast";
import { SelectField } from "../../components/form-field";
import { PageHeading } from "../../components/page-heading";
import { ProductIdentity } from "../../components/product-identity";
import { QuantityField } from "../../components/quantity-field";
import { SubmitButton } from "../../components/submit-button";
import { formatNumber } from "../../lib/format";
import { useJsonAction } from "../../components/use-json-action";

function ProductionForm({ businessDate, shiftNumber, products, onSaved }: {
  businessDate: string; shiftNumber: number; products: ShiftProduct[]; onSaved: () => void;
}) {
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  const [productionEntryId, setProductionEntryId] = useState(() => crypto.randomUUID());
  return (
    <form className="panel operation-editor" onSubmit={async (event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const formFields = new FormData(form);
      const path = `/api/shifts/${businessDate}/${shiftNumber}/production`;
      const producedUnits = Number(formFields.get("units"));
      if (await send(path, { id: productionEntryId, productCode: formFields.get("product"), producedUnits })) {
        form.reset();
        setProductionEntryId(crypto.randomUUID());
        showToast("success", "Hasil produksi tersimpan.");
        onSaved();
      }
    }}>
      <h2>Catat roti yang selesai dibuat</h2>
      <SelectField label="Jenis roti" name="product" required defaultValue="">
        <option value="" disabled>Pilih roti</option>
        {products.map(({ product }) => <option key={product.code} value={product.code}>{product.name}</option>)}
      </SelectField>
      <QuantityField label="Jumlah roti jadi (buah)" name="units" min={1} max={MAX_RECORDED_UNIT_COUNT} />
      <SubmitButton sending={sending}>Simpan hasil produksi</SubmitButton>
    </form>
  );
}

export function ProductionPage({ data: dashboard, reload }: { data: ProductionDashboard; reload: () => void }) {
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  const { shift, products, businessDate } = dashboard;
  const { description } = shiftStatus(shift);
  return (
    <>
      <PageHeading title="Produksi" description={description}
        actions={shift?.endedAt && <Link className="button button--outline" to="/laporan">Lihat laporan</Link>} />
      {!shift && <button className="button button--primary" type="button" disabled={sending} onClick={async () => {
        if (await send("/api/shifts/start")) {
          showToast("success", "Hari produksi sudah dimulai.");
          reload();
        }
      }}>{sending ? "Membuka…" : "Mulai hari produksi"}</button>}
      {shift && <div className="two-column-layout">
        <section className="panel">
          <h2>Hasil shift {shift.shiftNumber}</h2>
          {products.length ? <ul className="stock-history">
            {products.map(({ product, shiftProducedUnits }) => <li key={product.code}>
              <ProductIdentity product={product} /><span>{formatNumber(shiftProducedUnits)} buah</span>
            </li>)}
          </ul> : <p>Tambahkan jenis roti dari menu <Link to="/produk">Produk</Link>.</p>}
        </section>
        {!shift.endedAt && products.length > 0 && <ProductionForm key={`${businessDate}/${shift.shiftNumber}`}
          businessDate={businessDate} shiftNumber={shift.shiftNumber} products={products}
          onSaved={reload} />}
      </div>}
    </>
  );
}
