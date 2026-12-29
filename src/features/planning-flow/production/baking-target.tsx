import { Link } from "react-router-dom";
import { bakingTarget, traysLeft } from "../../../../shared/planning";
import type { ProductionDay, ProductionProduct } from "../../../../shared/production";
import { ProgressBar } from "../../../components/progress-bar";
import { productRow, SelectionTable } from "../../../components/selection-table";
import { formatNumber } from "../../../lib/format";

function TargetHeadline({ day, trays, units }: { day: ProductionDay; trays: number; units: number }) {
  if (day.closed) return <p className="baking-target__headline">Hari sudah ditutup</p>;
  if (trays > 0) {
    return (
      <>
        <p className="baking-target__headline">{formatNumber(trays)} loyang lagi</p>
        <p>Sampai {formatNumber(units)} roti jika semua loyang terisi penuh.</p>
      </>
    );
  }
  if (day.products.some(({ plan }) => plan)) return <p className="baking-target__headline">Tidak ada loyang tersisa</p>;
  return (
    <>
      <p className="baking-target__headline">Belum ada target</p>
      <p>Target muncul setelah rencana produksi disimpan. <Link to="/rencana-produksi">Buka rencana produksi</Link></p>
    </>
  );
}

/** The first thing the kitchen needs to see: how many trays still have to be baked today. */
export function BakingTarget({ day, product }: { day: ProductionDay; product: ProductionProduct }) {
  const target = bakingTarget(day);
  return (
    <section className="panel baking-target" aria-labelledby="baking-target-title">
      <h2 id="baking-target-title">Target hari ini</h2>
      <TargetHeadline day={day} trays={target.traysLeft} units={target.unitsLeft} />
      {target.plannedUnits > 0 && <ProgressBar label="Roti jadi dari total rencana" value={target.producedUnits} max={target.plannedUnits} />}
      <dl>
        <div><dt>Rencana</dt><dd>{formatNumber(target.plannedUnits)} roti</dd></div>
        <div><dt>Sudah jadi</dt><dd>{formatNumber(target.producedUnits)} roti</dd></div>
        <div><dt>Stok {product.name}</dt><dd>{formatNumber(product.availableUnits)} roti</dd></div>
      </dl>
    </section>
  );
}

function TraysCell({ day, product }: { day: ProductionDay; product: ProductionProduct }) {
  const { plan } = product;
  if (!plan) return "Belum ada";
  if (day.closed || plan.closed) return "Ditutup";
  const trays = traysLeft(day, product);
  if (trays > 0) return <strong className="trays-left">{formatNumber(trays)}</strong>;
  return plan.plannedTrays > 0 ? "Selesai" : "Tidak dibuat";
}

export function TargetTable({ day, selected, onSelect }: {
  day: ProductionDay; selected: ProductionProduct; onSelect: (productCode: string) => void;
}) {
  return (
    <section className="panel" aria-labelledby="production-products-title">
      <h2 id="production-products-title">Target per produk</h2>
      <SelectionTable titleId="production-products-title" nameColumn="Produk" columns={["Sisa loyang", "Rencana", "Jadi"]}
        selected={selected.code} onSelect={onSelect}
        rows={day.products.map((product) => productRow(product, [
          <TraysCell key="trays" day={day} product={product} />,
          product.plan ? formatNumber(product.plan.plannedTrays * product.unitsPerTray) : "Belum ada",
          formatNumber(product.producedUnits),
        ]))} />
    </section>
  );
}
