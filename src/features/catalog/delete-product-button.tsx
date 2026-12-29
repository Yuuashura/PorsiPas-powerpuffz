import { useNavigate } from "react-router-dom";
import type { Product } from "../../../shared/contracts";
import { useConfirmAction } from "../../components/action-confirmation";
import { useToast } from "../../components/action-toast";
import { useJsonAction } from "../../lib/use-json-action";

export function DeleteProductButton({ product, onDeleted }: { product: Product; onDeleted: () => void }) {
  const confirm = useConfirmAction();
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  const navigate = useNavigate();

  async function remove() {
    if (!await confirm({
      title: `Hapus ${product.name}?`,
      description: "Data penyiapannya ikut terhapus, seperti resep dan riwayat penjualan yang diisi manual. Produk yang sudah dihapus tidak bisa dikembalikan.",
      confirmLabel: "Hapus produk", destructive: true,
    })) return;
    if (!await send(`/api/catalog/${encodeURIComponent(product.code)}`, {}, "DELETE")) return;
    onDeleted();
    showToast("success", `${product.name} dihapus.`);
    navigate("/produk", { replace: true });
  }

  return (
    <button className="button button--outline delete-product" type="button" disabled={sending} onClick={remove}>
      {sending ? "Menghapus…" : "Hapus produk"}
    </button>
  );
}
