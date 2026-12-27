import { useState } from "react";
import { Link } from "react-router-dom";
import type { InventoryData, MaterialStock, StockMovement } from "../../../shared/inventory";
import { PageHeading } from "../../components/page-heading";
import { PageState } from "../../components/page-state";
import { SelectionButton } from "../../components/selection-button";
import { useApiData } from "../../lib/api";
import { formatLocalTime, formatMoney, formatNumber } from "../../lib/format";
import { notifyMaterialStockChange } from "../../lib/material-stock-change";
import { StockAdjustmentForm } from "./stock-adjustment-form";
import { MaterialPriceForm } from "./material-setup";

function MaterialList({ materials, selected, choose, planning }: {
  materials: MaterialStock[]; selected: string; choose: (code: string) => void; planning: boolean;
}) {
  return (
    <section className="panel" aria-labelledby="material-stock-title">
      <h2 id="material-stock-title">Stok bahan baku</h2>
      <table className="operation-table inventory-table" aria-labelledby="material-stock-title">
        <thead><tr><th scope="col">Bahan</th><th scope="col">Stok tersedia</th>{planning && <th scope="col">Harga / kg</th>}</tr></thead>
        <tbody>
          {materials.map((material) => (
            <tr key={material.code}>
              <th scope="row">
                <SelectionButton selected={selected === material.code} onSelect={() => choose(material.code)}>
                  {material.name}
                </SelectionButton>
              </th>
              <td>{material.stockGrams ? `${formatNumber(material.stockGrams)} g` : <span className="stock-badge stock-badge--empty">Habis</span>}</td>
              {planning && <td>{material.costPerKgIdr == null ? "Belum diisi" : formatMoney(material.costPerKgIdr)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted section-note">Pilih bahan untuk mencatat penerimaan atau mencocokkan stok fisik.</p>
    </section>
  );
}

const movementLabels: Record<StockMovement["kind"], string> = {
  receipt: "Masuk dari gudang pusat",
  correction: "Koreksi stok",
  usage: "Pemakaian harian",
};

function AdjustmentHistory({ movements, timezone }: { movements: StockMovement[]; timezone: string }) {
  return (
    <section className="panel" aria-labelledby="stock-history-title">
      <h2 id="stock-history-title">Riwayat mutasi bahan</h2>
      {movements.length ? (
        <ul className="stock-history">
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
        </ul>
      ) : <p className="muted section-note">Belum ada mutasi bahan.</p>}
    </section>
  );
}

function InventoryWorkspace({ data, reload, timezone, planning }: {
  data: InventoryData; reload: () => void; timezone: string; planning: boolean;
}) {
  const [selected, setSelected] = useState(data.materials[0]?.code ?? "");
  const [message, setMessage] = useState("");
  const material = data.materials.find(({ code }) => code === selected) ?? data.materials[0];
  function saved(status: string) {
    notifyMaterialStockChange();
    setMessage(status);
    reload();
  }
  return (
    <div className="operation-flow">
      {message && <p className="notice notice--success" role="status">{message}</p>}
      <div className="two-column-layout">
        {material ? <MaterialList materials={data.materials} selected={material.code} choose={setSelected} planning={planning} />
          : <p className="state-panel">Belum ada bahan baku di persediaan.</p>}
        {material && <StockAdjustmentForm key={material.code} material={material} reload={reload} onSaved={saved} />}
      </div>
      {planning && material && <MaterialPriceForm key={material.code} material={material} onSaved={saved} />}
      <AdjustmentHistory movements={data.movements} timezone={timezone} />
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
  const { data: inventory, error, reload } = useApiData<InventoryData>("/api/inventory");
  return (
    <>
      <PageHeading title="Persediaan bahan baku" description="Catat bahan dari gudang pusat dan koreksi hitungan stok fisik."
        actions={<Link className="button button--primary" to="/persediaan/tambah">Tambah bahan baku</Link>} />
      {error || !inventory ? <PageState error={error} retry={reload} /> : (
        <InventoryWorkspace data={inventory} reload={reload} timezone={timezone} planning={planning} />
      )}
    </>
  );
}
