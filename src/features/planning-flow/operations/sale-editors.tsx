import { useState, type SubmitEvent } from "react";
import { Link } from "react-router-dom";
import type { BreadLot } from "../../../../shared/bread-stock";
import { isRecordedUnitCount, MAX_RECORDED_UNIT_COUNT } from "../../../../shared/counts";
import type { DayProduct } from "../../../../shared/operations";
import { useConfirmAction } from "../../../components/action-confirmation";
import { ProductIdentity } from "../../../components/product-identity";
import { QuantityField } from "../../../components/quantity-field";
import { SubmitButton } from "../../../components/submit-button";
import { formatNumber } from "../../../lib/format";
import { FifoPreview } from "./sale-sources";
import { useOperationWrite } from "./use-operation-day";

/** `onRefused` reads the stock again, because a refusal means that another device was faster. */
type SaleEditorProps = { date: string; product: DayProduct; onSaved: (message: string) => void; onRefused: () => void };

export function SaleEditor({ date, product, onSaved, onRefused, lots, timezone }: SaleEditorProps & { lots: BreadLot[]; timezone: string }) {
  const [quantity, setQuantity] = useState("");
  const [id, setId] = useState(() => crypto.randomUUID());
  const { save, sending } = useOperationWrite(date);
  const units = Number(quantity);
  const valid = isRecordedUnitCount(units) && units > 0 && units <= product.availableUnits;

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || sending) return;
    if (!await save("sales", { id, productCode: product.code, units })) return onRefused();
    setId(crypto.randomUUID());
    setQuantity("");
    onSaved(`${formatNumber(units)} ${product.name} tercatat terjual.`);
  }

  return (
    <form className="form-stack" onSubmit={submit} aria-busy={sending}>
      <h2>Catat penjualan</h2>
      <ProductIdentity product={product} />
      <QuantityField label="Jumlah terjual" unit="roti" min={1} max={Math.min(product.availableUnits, MAX_RECORDED_UNIT_COUNT)}
        readOnly={sending} value={quantity} onChange={(event) => setQuantity(event.target.value)} aria-describedby="sale-stock" />
      <div className="notice" id="sale-stock">
        <h3>{valid ? `Sisa stok ${formatNumber(product.availableUnits - units)} roti` : `${formatNumber(product.availableUnits)} roti tersedia`}</h3>
        <p>Maksimal sejumlah stok siap jual produk ini.</p>
      </div>
      <FifoPreview lots={lots} units={valid ? units : 0} timezone={timezone} />
      <SubmitButton sending={sending}>Simpan penjualan</SubmitButton>
    </form>
  );
}

function MoreTrays({ product }: { product: DayProduct }) {
  if (product.availableUnits > 0 || product.planClosed) return null;
  return <p>
    Masih ada pembeli? <Link className="text-action" to={`/rencana-produksi?produk=${encodeURIComponent(product.code)}`}>Tambah loyang</Link>
  </p>;
}

export function StockoutEditor({ date, product, onSaved, onRefused }: SaleEditorProps) {
  const [quantity, setQuantity] = useState(product.unmetUnits?.toString() ?? "");
  const { save, sending } = useOperationWrite(date);
  const confirm = useConfirmAction();
  const unmetUnits = quantity === "" ? null : Number(quantity);
  const valid = unmetUnits === null || isRecordedUnitCount(unmetUnits);

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || sending) return;
    if (!await confirm({
      title: `Simpan catatan stok habis ${product.name}?`,
      description: unmetUnits === null ? "Permintaan yang belum terpenuhi akan dicatat sebagai tidak diketahui."
        : `Catatan akan memuat ${formatNumber(unmetUnits)} roti yang permintaannya belum terpenuhi.`,
      confirmLabel: "Simpan catatan",
    })) return;
    if (await save("stockout", { productCode: product.code, unmetUnits })) onSaved(`Catatan stok habis ${product.name} tersimpan.`);
    else onRefused();
  }

  return (
    <form className="form-stack" onSubmit={submit} aria-busy={sending}>
      <h2>Catat stok habis</h2>
      <ProductIdentity product={product} />
      <p className="muted">Catat roti yang masih dicari pembeli setelah stok habis, supaya perkiraan berikutnya tidak terlalu kecil.</p>
      <QuantityField label="Permintaan yang belum terpenuhi" unit="roti" max={MAX_RECORDED_UNIT_COUNT} required={false}
        readOnly={sending} placeholder="Belum diketahui" value={quantity} onChange={(event) => setQuantity(event.target.value)}
        hint="Hitung untuk seharian. Isi 0 jika semua pembeli terlayani, atau biarkan kosong jika jumlahnya belum diketahui." />
      <div className="notice">
        <h3>Data permintaan {formatNumber(product.soldUnits + (valid ? unmetUnits ?? 0 : 0))} roti</h3>
        <p>{unmetUnits === null ? "Baru dihitung dari yang terjual, karena permintaan yang belum terpenuhi tidak diketahui."
          : `${formatNumber(product.soldUnits)} terjual + ${formatNumber(unmetUnits)} belum terpenuhi.`}</p>
      </div>
      <SubmitButton sending={sending}>Simpan catatan</SubmitButton>
      <MoreTrays product={product} />
    </form>
  );
}
