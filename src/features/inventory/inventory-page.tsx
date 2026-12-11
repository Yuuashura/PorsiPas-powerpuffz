import { useState } from "react";
import { Link } from "react-router-dom";
import type { InventoryData, MaterialStock, StockMovement } from "../../../shared/inventory";
import { PageState } from "../../components/page-state";
import { useApiData } from "../../lib/api";
import { formatMoney, formatNumber } from "../../lib/format";
import { StockAdjustmentForm } from "./stock-adjustment-form";

const movementDate = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta",
});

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

function AdjustmentHistory({ movements }: { movements: StockMovement[] }) {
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
                  {movementDate.format(new Date(movement.recordedAt))}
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

function InventoryWorkspace({ data, reload }: { data: InventoryData; reload: () => void }) {
  const [selected, setSelected] = useState(data.materials[0].code);
  const [message, setMessage] = useState("");
  const material = data.materials.find(({ code }) => code === selected) ?? data.materials[0];
  return (
    <div className="operation-flow">
      {message && <p className="notice notice--success" role="status">{message}</p>}
      <div className="sales-layout">
        <MaterialList materials={data.materials} selected={material.code} choose={setSelected} />
        <StockAdjustmentForm key={material.code} material={material} reload={reload}
          onSaved={(saved) => { setMessage(saved); reload(); }} />
      </div>
      <AdjustmentHistory movements={data.movements} />
    </div>
  );
}

export function InventoryPage() {
  const { data, error, reload } = useApiData<InventoryData>("/api/inventory");
  return (
    <>
      <header className="page-heading">
        <div><h1>Persediaan bahan baku</h1><p>Catat bahan yang masuk dan sesuaikan stok dengan hasil pemeriksaan fisik.</p></div>
        <Link className="button button--outline" to="/rencana-produksi">Buka rencana produksi</Link>
      </header>
      {error || !data ? <PageState error={error} retry={reload} /> : data.materials.length ? (
        <InventoryWorkspace data={data} reload={reload} />
      ) : <p className="state-panel">Belum ada bahan baku di persediaan.</p>}
    </>
  );
}
