import type { Product } from "../../../shared/contracts";
import { useConfirmAction } from "../../components/action-confirmation";
import { useToast } from "../../components/action-toast";
import { TrashCan } from "../../components/delete-button";
import { SendButton } from "../../components/submit-button";
import { useJsonAction } from "../../components/use-json-action";
import { usePageNavigate } from "../../lib/page-navigate";

export function DeleteProductButton({ product }: { product: Product }) {
  const confirm = useConfirmAction();
  const { send, sending } = useJsonAction();
  const showToast = useToast();
  const leadTo = usePageNavigate();

  async function remove() {
    if (!await confirm({
      title: `Hapus ${product.name}?`,
      description: "Data penyiapannya ikut terhapus, seperti resep dan riwayat penjualan yang diisi manual. Produk yang sudah dihapus tidak bisa dikembalikan.",
      confirmLabel: "Hapus produk", destructive: true,
    })) return;
    if (!await send(`/api/catalog/${encodeURIComponent(product.code)}`, {}, "DELETE")) return;
    showToast("success", `${product.name} dihapus.`);
    leadTo("/produk", { replace: true });
  }

  return (
    <SendButton className="button button--outline delete-product" sending={sending} busyLabel="Menghapus…" onSend={remove}>
      <TrashCan />Hapus produk
    </SendButton>
  );
}
