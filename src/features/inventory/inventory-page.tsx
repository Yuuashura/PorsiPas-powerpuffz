import { useState } from "react";
import { Link } from "react-router-dom";
import type { MaterialStock, StockMovement } from "../../../shared/inventory";
import { useToast } from "../../components/action-toast";
import { PageHeading } from "../../components/page-heading";
import { PagedList } from "../../components/paged-list";
import { PageState } from "../../components/page-state";
import { SelectionTable } from "../../components/selection-table";
import { useApiData } from "../../lib/api";
import { formatLocalTime, formatMoney, formatNumber } from "../../lib/format";
import { notifyMaterialStockChange } from "../../lib/material-stock-change";
import { usePages, type Pages } from "../../lib/use-pages";
import { StockAdjustmentForm } from "./stock-adjustment-form";
import { MaterialPriceForm } from "./material-setup";

function MaterialList({ materials, selected, choose, planning }: {
  materials: MaterialStock[]; selected: string; choose: (code: string) => void; planning: boolean;
}) {
  return (
    <section className="panel" aria-labelledby="material-stock-title">
      <h2 id="material-stock-title">Stok bahan baku</h2>
      <SelectionTable titleId="material-stock-title" nameColumn="Bahan" columns={planning ? ["Stok", "Harga / kg"] : ["Stok"]}
        selected={selected} onSelect={choose}
        rows={materials.map(({ code, name, stockGrams, costPerKgIdr }) => ({
          code, name, identity: name,
          cells: [
            stockGrams ? `${formatNumber(stockGrams)} g` : <span key="stock" className="stock-badge stock-badge--empty">Habis</span>,
            costPerKgIdr == null ? "Belum diisi" : formatMoney(costPerKgIdr),
          ],
        }))} />
      <p className="muted section-note">Pilih bahan untuk mencatat penerimaan atau mencocokkan stok fisik.</p>
    </section>
  );
}

const movementLabels: Record<StockMovement["kind"], string> = {
  receipt: "Bahan masuk",
  correction: "Koreksi stok",
  usage: "Pemakaian harian",
};

function AdjustmentHistory({ list, timezone }: { list: Pages<StockMovement>; timezone: string }) {
  return (
    <section className="panel" aria-labelledby="stock-history-title">
      <h2 id="stock-history-title">Riwayat mutasi bahan</h2>
      <PagedList list={list} label="riwayat mutasi bahan" empty={<p className="muted section-note">Belum ada mutasi bahan.</p>}>
        {(movements) => <ul className="stock-history">
          {movements.map((movement) => (
            <li key={movement.id}>
              <div>
                <strong>{movement.materialName}</strong>
                <p>{movementLabels[movement.kind]} · <time dateTime={movement.recordedAt}>
                  {formatLocalTime(movement.recordedAt, timezone, true)}
                </time></p>
                {movement.note && <p>{movement.note}</p>}
              </div>
              <span>{formatNumber(movement.beforeGrams)} → {formatNumber(movement.afterGrams)} g</span>
            </li>
          ))}
        </ul>}
      </PagedList>
    </section>
  );
}

function InventoryWorkspace({ materials, reload, timezone, planning }: {
  materials: MaterialStock[]; reload: () => void; timezone: string; planning: boolean;
}) {
  const [selected, setSelected] = useState(materials[0]?.code ?? "");
  const showToast = useToast();
  const history = usePages<StockMovement>("/api/inventory/movements");
  const material = materials.find(({ code }) => code === selected) ?? materials[0];
  function saved(status: string) {
    notifyMaterialStockChange();
    showToast("success", status);
    reload();
    history.reload();
  }
  return (
    <div className="operation-flow">
      <div className="two-column-layout">
        {material ? <MaterialList materials={materials} selected={material.code} choose={setSelected} planning={planning} />
          : <p className="state-panel">Belum ada bahan baku di persediaan.</p>}
        {material && <StockAdjustmentForm key={material.code} material={material} reload={reload} onSaved={saved} />}
      </div>
      {planning && material && <MaterialPriceForm key={material.code} material={material} onSaved={saved} />}
      <AdjustmentHistory list={history} timezone={timezone} />
      <div className="closing-footer operation-footer">
        <Link className="button button--outline" to="/produk">Lihat katalog</Link>
        <Link className="button button--primary" to={planning ? "/rencana-produksi" : "/laporan"}>
          {planning ? "Kembali ke rencana produksi" : "Buka laporan"}
        </Link>
      </div>
    </div>
  );
}

export function InventoryPage({ timezone, planning = false }: { timezone: string; planning?: boolean }) {
  const { data: materials, error, reload } = useApiData<MaterialStock[]>("/api/inventory/materials");
  return (
    <>
      <PageHeading title="Persediaan bahan baku" description="Catat bahan masuk dari pasar, pemasok, atau gudang. Koreksi stok bila hitungan fisik berbeda."
        actions={<Link className="button button--primary" to="/persediaan/tambah">Tambah bahan baku</Link>} />
      {error || !materials ? <PageState error={error} retry={reload} /> : (
        <InventoryWorkspace materials={materials} reload={reload} timezone={timezone} planning={planning} />
      )}
    </>
  );
}
