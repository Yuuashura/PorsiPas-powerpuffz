import { useState } from "react";
import { Link } from "react-router-dom";
import type { MaterialStock } from "../../../shared/inventory";
import { useConfirmAction } from "../../components/action-confirmation";
import { useToast } from "../../components/action-toast";
import { PageHeading } from "../../components/page-heading";
import { OutdatedNotice, PageState } from "../../components/page-state";
import { useApiData } from "../../lib/api";
import { notifyMaterialStockChange } from "../../lib/material-stock-change";
import { useJsonAction } from "../../components/use-json-action";
import { MaterialPriceDialog } from "./material-price-dialog";
import { MaterialTable, type MaterialAction } from "./material-table";
import { MovementHistory, useMovementHistory } from "./movement-history";
import { StockAdjustmentDialog } from "./stock-adjustment-dialog";

function useMaterialRemoval(onRemoved: (message: string) => void) {
  const confirm = useConfirmAction();
  const { send } = useJsonAction();
  return async ({ code, name }: MaterialStock) => {
    if (!await confirm({
      title: `Hapus ${name}?`,
      description: "Riwayat bahan masuk dan koreksinya ikut terhapus. Bahan yang sudah dihapus tidak bisa dikembalikan.",
      confirmLabel: "Hapus bahan", destructive: true,
    })) return;
    if (await send(`/api/inventory/materials/${encodeURIComponent(code)}`, {}, "DELETE")) onRemoved(`${name} dihapus dari persediaan.`);
  };
}

function InventoryWorkspace({ materials, reload, timezone, planning }: {
  materials: MaterialStock[]; reload: () => void; timezone: string; planning: boolean;
}) {
  const [action, setAction] = useState<MaterialAction | null>(null);
  const showToast = useToast();
  const history = useMovementHistory();
  const material = materials.find(({ code }) => code === action?.code);
  const close = () => setAction(null);
  function saved(status: string) {
    // The answer can come late, when another form is open already. That one stays.
    setAction((current) => current === action ? null : current);
    notifyMaterialStockChange();
    showToast("success", status);
    reload();
    history.list.reload();
  }
  const remove = useMaterialRemoval(saved);
  function open(next: MaterialAction) {
    const chosen = materials.find(({ code }) => code === next.code);
    if (next.kind === "delete" && chosen) void remove(chosen);
    else setAction(next);
  }
  return (
    <div className="operation-flow">
      <div className="inventory-layout">
        {materials.length ? <MaterialTable materials={materials} planning={planning} open={open} />
          : <p className="state-panel">Belum ada bahan baku di persediaan.</p>}
        <MovementHistory history={history} timezone={timezone} />
      </div>
      {material && (action?.kind === "price" ? <MaterialPriceDialog material={material} onSaved={saved} onClose={close} />
        : <StockAdjustmentDialog material={material} planning={planning} reload={reload} onSaved={saved} onClose={close} />)}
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
      {!materials ? <PageState error={error} retry={reload} /> : <>
        <OutdatedNotice error={error} retry={reload} />
        <InventoryWorkspace materials={materials} reload={reload} timezone={timezone} planning={planning} />
      </>}
    </>
  );
}
