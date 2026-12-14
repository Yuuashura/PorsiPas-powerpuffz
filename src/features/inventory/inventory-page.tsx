import { useState } from "react";
import { Link } from "react-router-dom";
import type { InventoryData, MaterialStock, StockMovement } from "../../../shared/inventory";
import type { DashboardData } from "../../../shared/contracts";
import type { ReportData } from "../../../shared/reports";
import { PageState } from "../../components/page-state";
import { ProductIdentity } from "../../components/product-identity";
import { useApiData } from "../../lib/api";
import { formatLocalTime, formatMoney, formatNumber } from "../../lib/format";
import { StockAdjustmentForm } from "./stock-adjustment-form";
import { MaterialPriceForm, NewMaterialForm } from "./material-setup";

function BreadStock() {
  const { data, error, reload } = useApiData<ReportData>("/api/reports");
  const dashboard = useApiData<DashboardData>("/api/dashboard");
  return (
    <section className="panel" aria-labelledby="bread-stock-title">
      <h2 id="bread-stock-title">Roti dan hasil olahan</h2>
      {error || !data ? <PageState error={error} retry={reload} /> : <ul className="stock-history">
        {data.report?.day.items.map(({ product, allocation, morningConfirmed, remainingUnits }) => (
          <li key={product.code}><ProductIdentity product={product} />
            <span>{formatNumber(data.report?.day.closed ? allocation?.stored ?? 0 : morningConfirmed ? remainingUnits : 0)} roti
              {data.report?.day.closed ? " · Periksa besok" : ""}
            </span>
          </li>
        ))}
        <li><div><strong>Roti Kering</strong></div><span>{dashboard.data ? `${formatNumber(dashboard.data.dryStockPieces)} keping` : "—"}</span></li>
      </ul>}
      <Link className="button button--outline" to="/roti-kering">Buka pengolahan</Link>
    </section>
  );
}

function MaterialList({ materials, selected, choose }: {
  materials: MaterialStock[]; selected: string; choose: (code: string) => void;
}) {
  return (
    <section className="panel" aria-labelledby="material-stock-title">
      <h2 id="material-stock-title">Stok bahan baku</h2>
      <table className="operation-table inventory-table" aria-labelledby="material-stock-title">
        <thead><tr><th scope="col">Bahan</th><th scope="col">Stok tersedia</th><th scope="col">Biaya per kg</th></tr></thead>
        <tbody>
          {materials.map((material) => (
            <tr key={material.code} className={selected === material.code ? "selected-product" : undefined}>
              <th scope="row"><button type="button" className="pick-product material-pick"
                aria-pressed={selected === material.code} onClick={() => choose(material.code)}>{material.name}</button></th>
              <td>{material.stockGrams ? `${formatNumber(material.stockGrams)} g` : <span className="stock-badge stock-badge--empty">Habis</span>}</td>
              <td>{formatMoney(material.costPerKgIdr)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted plan-copy">Pilih bahan untuk mencatat penerimaan atau mencocokkan stok fisik.</p>
    </section>
  );
}

function AdjustmentHistory({ movements, timezone }: { movements: StockMovement[]; timezone: string }) {
  return (
    <section className="panel" aria-labelledby="stock-history-title">
      <h2 id="stock-history-title">Riwayat penerimaan dan koreksi</h2>
      {movements.length ? (
        <ul className="stock-history">
          {movements.map((movement) => (
            <li key={movement.id}>
              <div>
                <strong>{movement.materialName}</strong>
                <p>{movement.kind === "receipt" ? "Bahan masuk" : "Koreksi stok"} · <time dateTime={movement.recordedAt}>
                  {formatLocalTime(movement.recordedAt, timezone, true)}
                </time></p>
                {movement.note && <p>{movement.note}</p>}
              </div>
              <span>{formatNumber(movement.beforeGrams)} → {formatNumber(movement.afterGrams)} g</span>
            </li>
          ))}
        </ul>
      ) : <p className="muted plan-copy">Belum ada penerimaan atau koreksi yang tercatat.</p>}
    </section>
  );
}

function InventoryWorkspace({ data, reload, timezone }: { data: InventoryData; reload: () => void; timezone: string }) {
  const [selected, setSelected] = useState(data.materials[0]?.code ?? "");
  const [message, setMessage] = useState("");
  const material = data.materials.find(({ code }) => code === selected) ?? data.materials[0];
  function saved(status: string) {
    setMessage(status);
    reload();
  }
  return (
    <div className="operation-flow">
      {message && <p className="notice notice--success" role="status">{message}</p>}
      <div className="sales-layout">
        {material ? <MaterialList materials={data.materials} selected={material.code} choose={setSelected} />
          : <p className="state-panel">Belum ada bahan baku di persediaan.</p>}
        {material && <StockAdjustmentForm key={material.code} material={material} reload={reload} onSaved={saved} />}
      </div>
      <div className="sales-layout">
        <NewMaterialForm onSaved={saved} />
        {material && <MaterialPriceForm key={material.code} material={material} onSaved={saved} />}
      </div>
      <AdjustmentHistory movements={data.movements} timezone={timezone} />
      <BreadStock />
      <div className="closing-footer operation-footer">
        <Link className="button button--outline" to="/produk">Lihat katalog</Link>
        <Link className="button button--primary" to="/laporan">Buka laporan</Link>
      </div>
    </div>
  );
}

export function InventoryPage({ timezone }: { timezone: string }) {
  const { data, error, reload } = useApiData<InventoryData>("/api/inventory");
  return (
    <>
      <header className="page-heading">
        <div><h1>Persediaan bahan baku</h1><p>Catat bahan yang masuk dan sesuaikan stok dengan hasil pemeriksaan fisik.</p></div>
        <Link className="button button--outline" to="/rencana-produksi">Buka rencana produksi</Link>
      </header>
      {error || !data ? <PageState error={error} retry={reload} /> : (
        <InventoryWorkspace data={data} reload={reload} timezone={timezone} />
      )}
    </>
  );
}
